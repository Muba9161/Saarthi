package com.saarthi.driver.network

import com.saarthi.core.CoreConfig
import com.saarthi.core.util.DebugLog
import com.saarthi.driver.data.DriverAccountStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

/**
 * The half of Saarthi a driver talks to as a person.
 *
 * Separate from `SaarthiApi` in `:core`, and the separation is the point. That
 * client authenticates as a *device* and speaks to the device gateway; this one
 * authenticates as a *person* and speaks to the ordinary API. The two
 * credential populations are kept apart everywhere else in Saarthi — a device
 * token cannot approve anything, a user token cannot ingest telemetry — and
 * folding them into one client here would be the first place that stopped being
 * true.
 *
 * The driver app holds both at once: this one to sign in, scan a vehicle and be
 * approved onto it, and the device one afterwards to run the cockpit. Which is
 * exactly how the real thing works — the fleet approves a person, and the phone
 * then becomes the truck's terminal.
 */
class DriverApi(
    baseUrl: String,
    private val account: DriverAccountStore,
) : AccountCalls {

    @Volatile
    var baseUrl: String = baseUrl.trimEnd('/')
        private set

    private val json = Json {
        ignoreUnknownKeys = true
        explicitNulls = false
        encodeDefaults = true
        coerceInputValues = true
    }

    private val client = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(45, TimeUnit.SECONDS)
        .callTimeout(60, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .build()

    /** One refresh at a time, however many requests noticed the expiry. */
    private val refreshLock = Mutex()

    /** What went wrong, in the shape a screen can act on. */
    sealed class Failure(override val message: String) : Exception(message) {
        /** No usable connection. Wait, do not re-enter a password. */
        class Offline(cause: Throwable) : Failure("No connection to Saarthi.") {
            init {
                initCause(cause)
            }
        }

        /** Signed out, or never signed in. The app returns to sign-in. */
        data object SignedOut : Failure("Please sign in again.") {
            private fun readResolve(): Any = SignedOut
        }

        /**
         * The server refused, and said why in words worth showing.
         *
         * [code] is the server's own name for the refusal — `SECURE_ACCESS_REQUIRED`,
         * `BUSINESS_RULE_VIOLATION` — for a screen that has to tell two refusals
         * with the same status apart.
         */
        class Refused(val status: Int, message: String, val code: String? = null) : Failure(message)
    }

    // -----------------------------------------------------------------------
    // Being a person
    // -----------------------------------------------------------------------

    @Serializable
    data class SignInRequest(val email: String, val password: String)

    @Serializable
    data class RegisterRequest(
        val email: String,
        val password: String,
        val firstName: String,
        val lastName: String,
        /** The six digits emailed by [sendRegistrationCode], proving the address is theirs. */
        val emailCode: String,
        /**
         * Required, not optional.
         *
         * `registerSchema` takes a bare `phoneSchema` for every account type,
         * so a driver who left it blank was rejected by the server after
         * filling the whole form in. It is also the number a fleet rings when a
         * vehicle stops reporting, which is reason enough on its own.
         */
        val phone: String,
        /**
         * The commercial driving licence number, or null when the driver chose
         * "I'll do it later" — they add it afterwards from Profile. Omitted from
         * the body when null.
         */
        val licenseNumber: String? = null,
        /**
         * The fleet's joining code, when the driver already has one.
         *
         * Optional, as `registerSchema` makes it: a driver who finds Saarthi
         * before their fleet owner does still gets an account, and joins later
         * from the vehicle screen. Omitted from the body when null.
         */
        val fleetInviteCode: String? = null,
        /*
         * Both of these are fixed, and both are required by the server.
         *
         * This app registers drivers and nothing else, so the role is not a
         * question to put to somebody who has just installed it. Terms are
         * accepted by the sentence above the button on the sign-in screen —
         * `z.literal(true)` means the server will not take anything else, and
         * `encodeDefaults = true` above is what puts them both on the wire.
         */
        val role: String = "DRIVER",
        val acceptedTerms: Boolean = true,
    )

    @Serializable
    data class SessionUser(
        val id: String,
        val firstName: String = "",
        val lastName: String = "",
        val email: String = "",
        /** The profile photo, as a relative `/api/v1/media/...` URL; see [image]. */
        val avatarUrl: String? = null,
        /** The profile banner, likewise. */
        val coverUrl: String? = null,
    )

    @Serializable
    data class SessionOrganization(
        val id: String? = null,
        val name: String? = null,
        /** The person's role there. `DRIVER` is the one whose home is the driver's side. */
        val membershipRole: String? = null,
    )

    @Serializable
    data class SessionDriver(val awaitingFleet: Boolean = false, val licenseNumber: String? = null)

    @Serializable
    data class SessionDto(
        val user: SessionUser? = null,
        val organization: SessionOrganization? = null,
        /** Every business this person belongs to. */
        val organizations: List<SessionOrganization> = emptyList(),
        val driver: SessionDriver? = null,
        val permissions: List<String> = emptyList(),
        /** The account's "Festive looks". A server too old to send it means on. */
        val festiveLooks: Boolean = true,
    )

    /**
     * Whether this driver belongs to a fleet yet, and which.
     *
     * Read from the session every time one is issued — sign-in, every launch's
     * silent refresh, and joining — so it is never older than the credential.
     * A driver who registered without a code sits in a seat of their own until
     * they join; [name] is null for them rather than their own name dressed up
     * as a fleet's.
     */
    data class Fleet(val name: String?, val joined: Boolean)

    private val _fleet = MutableStateFlow<Fleet?>(null)
    val fleet: StateFlow<Fleet?> = _fleet.asStateFlow()

    /** True when the driver registered without a licence and has not added it yet. */
    private val _licenceMissing = MutableStateFlow(false)
    val licenceMissing: StateFlow<Boolean> = _licenceMissing.asStateFlow()

    /**
     * Whether this person may see a vehicle's full RC once they enter their
     * Secure PIN — a fleet owner who drives their own vehicle. The server still
     * decides, per vehicle; this only says whether to offer it.
     */
    private val _seesFullRc = MutableStateFlow(false)
    val seesFullRc: StateFlow<Boolean> = _seesFullRc.asStateFlow()

    /**
     * The owner's side of Vahak, for a driver who also has a business there:
     * [organizationId] is the business to move the session to first, or null
     * when the session already acts for it. Null for a driver and nothing else.
     */
    class Business(val name: String?, val organizationId: String?)

    private val _business = MutableStateFlow<Business?>(null)
    val business: StateFlow<Business?> = _business.asStateFlow()

    /** False once the session turns out to belong to somebody who does not drive at all. */
    var drives: Boolean = true
        private set

    private fun rememberSession(session: SessionDto?) {
        if (session != null) {
            drives = session.belongsToDriver() || session.driver != null
            _business.value = session.business()
        }
        if (session != null) _seesFullRc.value = FULL_RC_PERMISSION in session.permissions
        val driver = session?.driver ?: return
        _fleet.value = Fleet(
            name = if (driver.awaitingFleet) null else session.organization?.name,
            joined = !driver.awaitingFleet,
        )
        _licenceMissing.value = driver.licenseNumber.isNullOrBlank()
    }

    @Serializable
    data class AuthDto(
        val accessToken: String,
        val expiresIn: Long = 900,
        /**
         * Present only for native clients.
         *
         * A browser gets this as an httpOnly cookie it cannot read. The app
         * sends `X-Saarthi-Client` on every request, which is what makes the
         * server hand it over — and it is the whole reason a driver signs in
         * once rather than every shift.
         */
        val refreshToken: String? = null,
        val session: SessionDto? = null,
    )

    /** Who signed in, and so which side of Vahak opens. */
    sealed interface Entry {
        /** A driver: the session is kept here. */
        class Driver(val account: DriverAccountStore.Account) : Entry

        /** Anybody else: nothing is kept here, and the owner's side takes [refreshToken] over. */
        class Owner(val refreshToken: String) : Entry
    }

    /**
     * The one sign-in, for everybody. Saarthi says whose account it is, never
     * the phone: a driver's opens here, and any other is passed on.
     */
    suspend fun signIn(email: String, password: String): Entry {
        val auth = tokens("/api/v1/auth/login", json.encodeToString(SignInRequest.serializer(), SignInRequest(email, password)))
        val refresh = auth.refreshToken
        return if (auth.session?.belongsToDriver() == false && refresh != null) Entry.Owner(refresh) else Entry.Driver(keep(auth))
    }

    /**
     * Give this session up to the owner's side, moved to [business] first when
     * it acts for the fleet the person drives for. The refresh token is
     * returned and stays here until [forget], so nothing is lost if the other
     * side cannot take it.
     */
    suspend fun handOver(business: Business): String {
        business.organizationId?.let { id ->
            val raw = send(
                "POST",
                "/api/v1/auth/switch-organization",
                json.encodeToString(SwitchRequest.serializer(), SwitchRequest(id)),
            )
            val auth = json.decodeFromString(Envelope.serializer(AuthDto.serializer()), raw).data
            account.account.value?.takeIf { auth != null }?.let { account.store(it, auth!!.accessToken, auth.expiresIn, auth.refreshToken) }
        }
        return account.refreshToken ?: throw Failure.SignedOut
    }

    @Serializable
    private data class SwitchRequest(val organizationId: String)

    @Serializable
    private data class ForgotPasswordRequest(val email: String)

    @Serializable
    private data class ForgotPasswordResponse(val message: String, val devToken: String? = null)

    /**
     * Send a password reset link to [email].
     *
     * The server never reveals whether an address belongs to an account,
     * so the sentence it returns is the one to show; null when it sent none.
     */
    suspend fun forgotPassword(email: String): String? {
        val raw = send(
            "POST",
            "/api/v1/auth/forgot-password",
            json.encodeToString(ForgotPasswordRequest.serializer(), ForgotPasswordRequest(email.trim())),
            authenticated = false,
        )
        return json.decodeFromString(Envelope.serializer(ForgotPasswordResponse.serializer()), raw).data?.message
            ?.ifBlank { null }
    }

    @Serializable
    private data class EmailCodeRequest(val email: String, val firstName: String?)

    /** A code on its way to the driver's inbox. */
    @Serializable
    data class EmailCode(
        val sentTo: String,
        val expiresIn: Int = 600,
        /** Seconds before another code may be asked for. */
        val resendIn: Int = 60,
        /** Only from a server with no mailbox, outside production. */
        val devCode: String? = null,
    )

    /**
     * Email the one-time code registration asks for.
     *
     * The server opens an account only for an address its owner can read, so
     * this goes out before `register`, and the code comes back with it.
     */
    suspend fun sendRegistrationCode(email: String, firstName: String?): EmailCode {
        val raw = send(
            "POST",
            "/api/v1/auth/register/email-code",
            json.encodeToString(EmailCodeRequest.serializer(), EmailCodeRequest(email.trim(), firstName?.takeIf { it.isNotBlank() })),
            authenticated = false,
        )
        return json.decodeFromString(Envelope.serializer(EmailCode.serializer()), raw).data
            ?: throw Failure.Refused(200, "Saarthi did not confirm the code was sent.")
    }

    suspend fun register(request: RegisterRequest): DriverAccountStore.Account =
        authenticate(
            "/api/v1/auth/register",
            json.encodeToString(RegisterRequest.serializer(), request),
        )

    /**
     * Get back in without asking the driver anything.
     *
     * Called on launch. Null means there is no session to restore: none was
     * ever stored, or Saarthi rejected it because the thirty days elapsed or
     * the fleet revoked it, and the honest response is the sign-in screen.
     *
     * Throws when Saarthi could not be asked (no signal, a rate limit, a server
     * error). The session is kept, and the caller says there is no connection
     * rather than showing a sign-in screen to a driver who is still signed in.
     */
    suspend fun restore(): DriverAccountStore.Account? = refreshLock.withLock { refreshHeld() }

    /**
     * Exchange the refresh token this process holds. The caller holds [refreshLock].
     *
     * Separate from [restore] because `Mutex` is not re-entrant: [bearer] already
     * holds the lock when it needs a refresh, and calling [restore] from there
     * suspended forever on the second `withLock`.
     *
     * The token is read here, under the lock, rather than before it. A caller
     * that waited behind another refresh must use the token that refresh just
     * rotated in; the one it saw before waiting is already dead on the server.
     *
     * Returns null when there is no credential, or when Saarthi rejected it
     * outright (see [rejectsCredential]). Anything else, such as no signal, a
     * rate limit or a server error, is thrown and the credential is kept.
     */
    private suspend fun refreshHeld(): DriverAccountStore.Account? {
        val refresh = account.refreshToken ?: return null
        return try {
            authenticate("/api/v1/auth/refresh", buildRefreshBody(refresh))
        } catch (error: Failure) {
            if (!error.rejectsCredential()) throw error
            DebugLog.debug(TAG, "Saarthi rejected the stored session: ${error.message}")
            account.clear()
            null
        }
    }

    /**
     * Restore a session from a credential Quick Login just unsealed.
     *
     * The same exchange `restore` performs, with the token supplied rather than
     * read from the account store — because when Quick Login is on, the store
     * does not have it. The server is still the authority: an unlocked PIN says
     * who is holding the phone, and only this call can say the session lives.
     *
     * Null only when Saarthi rejected the credential. A dropped connection or a
     * busy server is thrown instead, because neither says anything about the
     * session, and treating them as expiry sent drivers with a weak signal back
     * to the password screen right after a correct PIN.
     */
    suspend fun restoreWith(refreshToken: String): DriverAccountStore.Account? = refreshLock.withLock {
        try {
            authenticate("/api/v1/auth/refresh", buildRefreshBody(refreshToken))
        } catch (error: Failure) {
            if (!error.rejectsCredential()) throw error
            DebugLog.debug(TAG, "Unsealed credential was refused: ${error.message}")
            null
        }
    }

    /**
     * Whether a failed refresh means the credential itself is finished.
     *
     * Only 401 (expired, revoked or unknown) and 403 (account no longer active)
     * mean that. The refresh route is rate-limited and can fail like any other
     * route, and a 429 or 5xx used to delete the stored session, which signed
     * the driver out because the server was briefly busy.
     */
    private fun Failure.rejectsCredential(): Boolean =
        this is Failure.Refused && status in REJECTED_CREDENTIAL_STATUSES

    private suspend fun authenticate(path: String, body: String): DriverAccountStore.Account = keep(tokens(path, body))

    /** A new session, not yet kept anywhere. */
    private suspend fun tokens(path: String, body: String): AuthDto {
        val raw = send("POST", path, body, authenticated = false)
        return json.decodeFromString(Envelope.serializer(AuthDto.serializer()), raw).data
            ?: throw Failure.Refused(200, "Saarthi answered but sent nothing back.")
    }

    private fun keep(auth: AuthDto): DriverAccountStore.Account {
        val user = auth.session?.user
            ?: throw Failure.Refused(200, "Saarthi did not say who signed in.")

        val stored = DriverAccountStore.Account(
            userId = user.id,
            name = listOf(user.firstName, user.lastName).filter { it.isNotBlank() }
                .joinToString(" ")
                .ifBlank { user.email },
            email = user.email,
            avatarUrl = user.avatarUrl?.takeIf { it.isNotBlank() },
            coverUrl = user.coverUrl?.takeIf { it.isNotBlank() },
            festiveLooks = auth.session?.festiveLooks != false,
        )
        account.store(stored, auth.accessToken, auth.expiresIn, auth.refreshToken)
        rememberSession(auth.session)
        return stored
    }

    @Serializable
    private data class JoinFleetRequest(val fleetInviteCode: String)

    /**
     * Join a fleet with the code its owner gave out.
     *
     * The code is the authorisation — the server checks it, the fleet's room
     * on its plan, and that the driver is not already employed elsewhere, and
     * says so in words when any of those fails. On success the session moves
     * to the new fleet: a fresh access token comes back on the same session, so
     * the stored refresh token stays exactly as it was.
     */
    suspend fun joinFleet(code: String): Fleet {
        val raw = send(
            "POST",
            "/api/v1/drivers/me/fleet",
            json.encodeToString(JoinFleetRequest.serializer(), JoinFleetRequest(code.trim().uppercase())),
        )
        val auth = json.decodeFromString(Envelope.serializer(AuthDto.serializer()), raw).data
            ?: throw Failure.Refused(200, "Saarthi did not confirm the fleet.")
        account.account.value?.let { current ->
            account.store(current, auth.accessToken, auth.expiresIn, auth.refreshToken)
        }
        rememberSession(auth.session)
        return _fleet.value ?: Fleet(name = auth.session?.organization?.name, joined = true)
    }

    @Serializable
    private data class AddLicenceRequest(val licenseNumber: String)

    /**
     * Record the licence of a driver who registered without one.
     *
     * Only ever the first time: once a licence is on record it is the fleet's
     * to change, and the server refuses a second one in words.
     */
    suspend fun addLicence(number: String) {
        send(
            "PUT",
            "/api/v1/drivers/me/licence",
            json.encodeToString(AddLicenceRequest.serializer(), AddLicenceRequest(number.trim().uppercase())),
        )
        _licenceMissing.value = false
    }

    /**
     * The refresh body, built through the serialiser rather than by hand.
     *
     * A token interpolated into a JSON string literal is a token that breaks
     * the payload the moment it contains a quote or a backslash. Base64url
     * tokens do not today, which is exactly why the hand-rolled version worked
     * and would have failed silently the day the format changed.
     */
    private fun buildRefreshBody(refreshToken: String): String =
        json.encodeToString(RefreshRequest.serializer(), RefreshRequest(refreshToken))

    @Serializable
    private data class RefreshRequest(val refreshToken: String)

    /** Give up the session on this phone, and tell the server to forget it. */
    suspend fun signOut() {
        runCatching { send("POST", "/api/v1/auth/logout", "{}", authenticated = true) }
        forget()
    }

    /** Forget the session here and nowhere else: it lives on, on the owner's side. */
    fun forget() {
        account.clear()
        drives = true
        _fleet.value = null
        _business.value = null
        _licenceMissing.value = false
        _seesFullRc.value = false
    }

    // -----------------------------------------------------------------------
    // Arriving at a vehicle
    // -----------------------------------------------------------------------

    /**
     * Which vehicle, and how the driver named it.
     *
     * Exactly one of the two, which the server also enforces. Sending both
     * would be an app that cannot decide, and silently preferring one would
     * make the other's failures impossible to explain.
     */
    @Serializable
    data class RequestAssignment(
        val qrToken: String? = null,
        val registrationNumber: String? = null,
        val latitude: Double? = null,
        val longitude: Double? = null,
    )

    @Serializable
    data class AssignmentDto(
        val id: String,
        val status: String,
        val vehicleId: String? = null,
        val registrationNumber: String? = null,
        val selfieCapturedAt: String? = null,
        val submittedAt: String? = null,
        val decidedAt: String? = null,
        val rejectionReason: String? = null,
        /** Only on the driver's own request and `mine`; null on every other reply. */
        val vehicleSetup: VehicleSetupDto? = null,
    )

    /**
     * How to set this phone up for the vehicle it scanned.
     *
     * [assignedToYou]: the owner assigned this driver to the vehicle, so the
     * phone pairs straight after the scan and stays paired across shifts.
     * [tracker]: `OBD_BLUETOOTH` means connect the adapter now; `CONNECTED_4G`
     * means the tracker reports and the phone's position is not used.
     */
    @Serializable
    data class VehicleSetupDto(
        val assignedToYou: Boolean = false,
        val tracker: String? = null,
    )

    /**
     * Scan a vehicle's QR and ask to drive it.
     *
     * Scanning is not authorisation. This opens a request and nothing more —
     * the fleet still decides, exactly as it does when a tablet is fitted.
     */
    suspend fun requestAssignmentByQr(
        qrToken: String,
        latitude: Double?,
        longitude: Double?,
    ): AssignmentDto = requestAssignment(
        RequestAssignment(qrToken = qrToken, latitude = latitude, longitude = longitude),
    )

    /**
     * Ask to drive the vehicle whose number the driver typed.
     *
     * For a sticker that is peeling, filthy, or on a trailer parked nose-in
     * against a wall. Normalisation happens on the server with the same
     * function that normalised the number on its way into the database, so the
     * app deliberately sends what the driver typed rather than guessing at a
     * second format.
     */
    suspend fun requestAssignmentByNumber(
        registrationNumber: String,
        latitude: Double?,
        longitude: Double?,
    ): AssignmentDto = requestAssignment(
        RequestAssignment(
            registrationNumber = registrationNumber,
            latitude = latitude,
            longitude = longitude,
        ),
    )

    private suspend fun requestAssignment(body: RequestAssignment): AssignmentDto = post(
        "/api/v1/terminal/assignments/request",
        json.encodeToString(RequestAssignment.serializer(), body),
        AssignmentDto.serializer(),
    )

    /** The request this driver already has open, if any. Survives a reinstall. */
    suspend fun myAssignment(): AssignmentDto? {
        val raw = send("GET", "/api/v1/terminal/assignments/mine", null)
        return json.decodeFromString(Envelope.serializer(AssignmentDto.serializer()), raw).data
    }

    /** Attach the arrival photograph. Retaking before submission replaces it. */
    suspend fun uploadSelfie(assignmentId: String, jpeg: ByteArray): AssignmentDto =
        withContext(Dispatchers.IO) {
            val body = MultipartBody.Builder()
                .setType(MultipartBody.FORM)
                .addFormDataPart(
                    "file",
                    "selfie.jpg",
                    jpeg.toRequestBody("image/jpeg".toMediaType()),
                )
                .build()

            val request = Request.Builder()
                .url("$baseUrl/api/v1/terminal/assignments/$assignmentId/selfie")
                .post(body)
                .header("Authorization", "Bearer ${bearer()}")
                .header("X-Saarthi-Client", "driver/${CoreConfig.versionName}")
                .build()

            val raw = execute(request)
            json.decodeFromString(Envelope.serializer(AssignmentDto.serializer()), raw).data
                ?: throw Failure.Refused(200, "Saarthi did not confirm the photo.")
        }

    /** Send the request to the fleet. */
    suspend fun submit(assignmentId: String): AssignmentDto = post(
        "/api/v1/terminal/assignments/$assignmentId/submit",
        "{}",
        AssignmentDto.serializer(),
    )

    /** Withdraw it — the driver walked away, or scanned the wrong truck. */
    suspend fun cancel(assignmentId: String): AssignmentDto = post(
        "/api/v1/terminal/assignments/$assignmentId/cancel",
        "{}",
        AssignmentDto.serializer(),
    )

    @Serializable
    data class VehiclePairingDto(
        val pairingCode: String? = null,
        val registrationNumber: String? = null,
    )

    /**
     * Claim the vehicle, now that the fleet has approved this driver onto it.
     *
     * Returns an ordinary pairing code, which the app immediately redeems
     * through the device gateway. From that moment the phone is the vehicle's
     * terminal and the shared cockpit works exactly as it does on a tablet.
     */
    suspend fun vehiclePairing(assignmentId: String): VehiclePairingDto = post(
        "/api/v1/terminal/assignments/$assignmentId/vehicle-pairing",
        "{}",
        VehiclePairingDto.serializer(),
    )

    // -----------------------------------------------------------------------
    // Transport
    // -----------------------------------------------------------------------

    @Serializable
    private data class Envelope<T>(val success: Boolean = true, val data: T? = null, val error: ApiError? = null)

    @Serializable
    private data class ApiError(val code: String? = null, val message: String? = null)

    /** A signed-in POST, for this client and the account's other features — see [OwnerRcApi]. */
    override suspend fun <T> post(path: String, body: String, serializer: KSerializer<T>): T {
        val raw = send("POST", path, body)
        return json.decodeFromString(Envelope.serializer(serializer), raw).data
            ?: throw Failure.Refused(200, "Saarthi answered but sent nothing back.")
    }

    /**
     * A POST that proves itself with [header] rather than the sign-in — a shared ride's
     * reporting key, which keeps working after the sign-in lapses in a pocket.
     */
    internal suspend fun <T> postWith(header: Pair<String, String>, path: String, body: String, serializer: KSerializer<T>): T {
        val raw = send("POST", path, body, authenticated = false, extraHeader = header)
        return json.decodeFromString(Envelope.serializer(serializer), raw).data
            ?: throw Failure.Refused(200, "Saarthi answered but sent nothing back.")
    }

    /**
     * The bytes of an image Saarthi itself handed out, such as the driver's
     * profile photo or banner. Null when it cannot be had for any reason; a
     * picture is never worth an error on screen, and the caller falls back to
     * initials.
     *
     * Media is served only to a signed-in session, so the bearer token goes
     * with it, and only to Saarthi's own address. One retry after a refresh,
     * exactly as [send] does, because an expired access token is the usual
     * reason a photo would otherwise vanish mid-session.
     */
    suspend fun image(url: String): ByteArray? = withContext(Dispatchers.IO) {
        val full = if (url.startsWith("/")) "$baseUrl$url" else url
        if (!full.startsWith("$baseUrl/")) return@withContext null
        try {
            fetchImage(full) ?: restore()?.let { fetchImage(full) }
        } catch (error: Failure) {
            DebugLog.debug(TAG, "Image unavailable: ${error.message}")
            null
        }
    }

    /** One authenticated GET for [image]. Null on a 401, so the caller can refresh and retry. */
    private suspend fun fetchImage(url: String): ByteArray? {
        val request = Request.Builder()
            .url(url)
            .header("Authorization", "Bearer ${bearer()}")
            .header("X-Saarthi-Client", "driver/${CoreConfig.versionName}")
            .build()
        val response = try {
            client.newCall(request).execute()
        } catch (error: IOException) {
            throw Failure.Offline(error)
        }
        return response.use { raw ->
            when {
                raw.isSuccessful -> raw.body?.bytes()
                raw.code == 401 -> null
                else -> throw Failure.Refused(raw.code, "The image could not be loaded.")
            }
        }
    }

    /** A signed-in PATCH whose answer the caller does not need, such as a profile preference. */
    internal suspend fun patch(path: String, body: String) {
        send("PATCH", path, body)
    }

    /** A signed-in GET, likewise. Null when the server answered with nothing. */
    override suspend fun <T> get(path: String, serializer: KSerializer<T>): T? {
        val raw = send("GET", path, null)
        return json.decodeFromString(Envelope.serializer(serializer), raw).data
    }

    /**
     * A valid access token, refreshing once if the held one is stale.
     *
     * A refresh that fails for a transient reason throws that reason (usually
     * [Failure.Offline]), so the screen says there is no connection rather than
     * "Please sign in again" to a driver whose session is fine.
     */
    private suspend fun bearer(): String {
        if (account.hasUsableAccessToken()) return account.accessToken!!
        refreshLock.withLock {
            if (account.hasUsableAccessToken()) return account.accessToken!!
            refreshHeld() ?: throw Failure.SignedOut
        }
        return account.accessToken ?: throw Failure.SignedOut
    }

    private suspend fun send(
        method: String,
        path: String,
        body: String?,
        authenticated: Boolean = true,
        retryAfterRefresh: Boolean = true,
        extraHeader: Pair<String, String>? = null,
    ): String = withContext(Dispatchers.IO) {
        val builder = Request.Builder().url("$baseUrl$path")
        when (method) {
            "GET" -> builder.get()
            "POST" -> builder.post((body ?: "{}").toRequestBody(JSON_MEDIA))
            "PUT" -> builder.put((body ?: "{}").toRequestBody(JSON_MEDIA))
            "PATCH" -> builder.patch((body ?: "{}").toRequestBody(JSON_MEDIA))
            else -> throw IllegalArgumentException("Unsupported method $method")
        }

        if (authenticated) builder.header("Authorization", "Bearer ${bearer()}")
        extraHeader?.let { (name, value) -> builder.header(name, value) }
        builder.header("Accept", "application/json")
        // The header that makes the server return a refresh token in the body.
        // Without it a driver signs in every time they open the app.
        builder.header("X-Saarthi-Client", "driver/${CoreConfig.versionName}")

        val request = builder.build()

        try {
            execute(request, authenticated)
        } catch (error: Failure.SignedOut) {
            if (!authenticated || !retryAfterRefresh) throw error
            // Exactly one retry. A loop that refreshes on every 401 turns a
            // revoked driver into a handset hammering the auth endpoint until
            // its battery dies.
            restore() ?: throw error
            send(method, path, body, authenticated, retryAfterRefresh = false)
        }
    }

    private fun execute(request: Request, authenticated: Boolean = true): String {
        val response = try {
            client.newCall(request).execute()
        } catch (error: IOException) {
            throw Failure.Offline(error)
        }

        response.use { raw ->
            val payload = raw.body?.string().orEmpty()
            if (raw.isSuccessful) return payload

            val parsed = runCatching {
                json.decodeFromString(Envelope.serializer(NoData.serializer()), payload).error
            }.getOrNull()

            /*
             * A 401 means two different things, and they must not read alike.
             *
             * On a request that carried a token it means the session is over —
             * expired, or revoked by the fleet — and the app should quietly go
             * back to sign-in. On sign-in itself there is no session to lose:
             * it means the email or the password is wrong, and the server says
             * so in the body.
             *
             * Both used to become `SignedOut`, so a driver who mistyped their
             * password on the sign-in screen was told "Please sign in again" —
             * on the sign-in screen, with no hint that anything was wrong with
             * what they typed. The server's own sentence is the useful one.
             */
            if (raw.code == 401) {
                if (authenticated) throw Failure.SignedOut
                throw Failure.Refused(
                    raw.code,
                    parsed?.message ?: "The email address or password is incorrect.",
                )
            }

            // The path and the status, never the body: a sign-in payload
            // carries the password this method just sent.
            DebugLog.warn(TAG, "${raw.code} ${request.method} ${request.url.encodedPath}")
            throw Failure.Refused(raw.code, parsed?.message ?: "Saarthi refused that request.", parsed?.code)
        }
    }

    @Serializable
    private class NoData

    private companion object {
        const val TAG = "DriverApi"

        /** `Permission.VEHICLE_LOOKUP_SENSITIVE` — held by a fleet owner, never by a driver alone. */
        const val FULL_RC_PERMISSION = "vehicles.lookup.sensitive"

        /** `TOKEN_INVALID` and `FORBIDDEN` from the refresh route; see [rejectsCredential]. */
        val REJECTED_CREDENTIAL_STATUSES = setOf(401, 403)

        val JSON_MEDIA = "application/json; charset=utf-8".toMediaType()
    }
}

/** The role whose home is the driver's side of Vahak. */
private const val DRIVER_ROLE = "DRIVER"

/** Whether this session is a driver's: they drive for the business it acts for, or have none. */
internal fun DriverApi.SessionDto.belongsToDriver(): Boolean =
    organization?.membershipRole?.let { it == DRIVER_ROLE } ?: (driver != null)

/** The business this person has besides driving, if any: the one the session acts for first. */
internal fun DriverApi.SessionDto.business(): DriverApi.Business? {
    val now = organization
    if (now?.membershipRole != null && now.membershipRole != DRIVER_ROLE) return DriverApi.Business(now.name, organizationId = null)
    val other = organizations.firstOrNull { it.id != null && it.membershipRole != null && it.membershipRole != DRIVER_ROLE } ?: return null
    return DriverApi.Business(other.name, other.id)
}
