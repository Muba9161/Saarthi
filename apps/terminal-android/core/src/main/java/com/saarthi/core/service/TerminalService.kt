package com.saarthi.core.service

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.Manifest
import android.content.pm.PackageManager
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.core.app.NotificationCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner
import com.saarthi.core.R
import com.saarthi.core.CoreConfig
import com.saarthi.core.SaarthiApp
import com.saarthi.core.domain.TerminalState
import com.saarthi.core.util.DebugLog
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * The terminal's heartbeat, in the literal sense.
 *
 * A foreground service, because a terminal has to keep reporting while the
 * driver is looking at a map, at nothing, or at another app entirely — and
 * because Android will otherwise stop a backgrounded app from touching location
 * within minutes. There is no way to build a vehicle tracker without one.
 *
 * The permanent notification is not a technicality to be minimised. It is the
 * privacy notice: the one surface a person in the cab reliably sees, saying
 * plainly that this tablet is reporting position for a named vehicle, for as
 * long as it is doing so. It names the vehicle deliberately — a terminal that
 * has been moved between trucks and not re-paired is a real failure, and this is
 * where it becomes visible to somebody who can act on it.
 *
 * Three loops run here, at three cadences, because they answer three different
 * questions:
 *
 *   * **Telemetry** at the server-configured interval — where is the vehicle.
 *   * **Heartbeat** every 30 s — is the terminal alive, and how is it doing.
 *     Separate from telemetry because a parked truck is silent and perfectly
 *     healthy, and conflating the two would report every stationary vehicle as
 *     a fault.
 *   * **Upload** whenever there is something buffered — which is a different
 *     schedule from producing, because the whole point of the buffer is that
 *     they come apart in a tunnel.
 */
class TerminalService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private var loops: MutableList<Job> = mutableListOf()

    /**
     * Whether this device should be reading and sending telemetry right now.
     *
     * Always, for a fitted tablet: it belongs to the vehicle and reports whenever
     * it is paired. Only during an approved shift, for the driver app: a driver's
     * own phone stays paired to their vehicle between shifts, and Saarthi records
     * its readings only while a shift is approved — so outside one, running GPS
     * and sending frames would spend the driver's battery and mobile data on
     * something the server throws away.
     */
    private val reporting = MutableStateFlow(!reportsOnlyOnShift)

    private val reportsOnlyOnShift: Boolean
        get() = CoreConfig.host == CoreConfig.Host.DRIVER

    private val app: SaarthiApp by lazy { SaarthiApp.from(this) }

    /**
     * Whether this service holds the `camera` foreground type, without which
     * Android 11+ will not let it open the lens while the app is in the back.
     */
    @Volatile private var cameraTypeHeld = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }

        /*
         * Refuse to start rather than crash.
         *
         * From Android 14 a foreground service declared `location` may only be
         * started while the app actually holds a location permission, and the
         * platform enforces that by throwing `SecurityException` out of
         * `startForeground` — which, in a service, means the process dies. With
         * START_STICKY the system then restarts it, and it dies again: a crash
         * loop that looks to the person holding the phone like an app that will
         * not open.
         *
         * It is reachable on any ordinary path: a driver who declines the
         * permission prompt, a phone that reboots and fires BOOT_COMPLETED
         * before anybody has granted anything, or a driver who revokes location
         * in Settings weeks later.
         *
         * Stopping quietly is the honest response. There is nothing to report
         * without a position, and the cockpit already says so.
         */
        if (!hasLocationPermission()) {
            DebugLog.warn(
                TAG,
                "Not starting: no location permission, so there is nothing to report",
            )
            stopSelf()
            return START_NOT_STICKY
        }

        enterForeground()

        if (loops.isEmpty()) startLoops()

        // START_STICKY: a terminal killed for memory must come back on its own.
        // A tablet that stopped reporting overnight because Android reclaimed it
        // is a journey nobody can account for afterwards.
        return START_STICKY
    }

    /**
     * Enter the foreground: always as `location`, and also as `camera` on a
     * driver's phone when Android will allow it.
     *
     * Android grants the camera type only while the app is in front (or to a
     * service that already holds it), so a service started at boot or restarted
     * after being killed comes up without it. [upgradeForCamera] adds it the
     * next time the driver opens Humsafar. Asking for it when it would be
     * refused throws, which in a service kills the process; the fallback keeps
     * the reporting running either way.
     */
    private fun enterForeground() {
        val withCamera = mayDeclareCamera()
        val location = ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
        val types = if (withCamera) location or ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA else location
        cameraTypeHeld = try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, buildNotification(), types)
            withCamera
        } catch (refused: SecurityException) {
            if (!withCamera) throw refused
            DebugLog.warn(TAG, "Camera type refused, reporting without it: ${refused.message}")
            ServiceCompat.startForeground(this, NOTIFICATION_ID, buildNotification(), location)
            false
        }
    }

    /** Add the camera type once the driver has Humsafar in front, if it is missing. */
    private fun upgradeForCamera() {
        if (!cameraTypeHeld && mayDeclareCamera()) enterForeground()
    }

    private fun mayDeclareCamera(): Boolean =
        app.liveCamera != null &&
            // Below Android 11 a foreground service may use the camera without
            // declaring it, and the type does not exist yet.
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
            hasCameraPermission() &&
            (cameraTypeHeld || appInFront())

    private fun appInFront(): Boolean =
        ProcessLifecycleOwner.get().lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)

    private fun hasCameraPermission(): Boolean =
        ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) ==
            PackageManager.PERMISSION_GRANTED

    /** Why the owner's START_CAMERA cannot be carried out right now, or null. */
    private fun cameraBlocker(): String? = when {
        !reporting.value -> "The driver is not on an approved shift."
        !hasCameraPermission() -> "Humsafar has no camera permission on this phone."
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && !cameraTypeHeld ->
            "Android allows the camera only after Humsafar is opened on the phone. Ask the driver to open it once."
        else -> null
    }

    /** Either precision, because the coarse grant is a real answer too. */
    private fun hasLocationPermission(): Boolean =
        ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED

    private fun startLoops() {
        val repository = app.repository

        // --- Bring-up -------------------------------------------------------
        loops += serviceScope.launch {
            repository.ensureEnrolled()
            repository.refresh()
            // The adapter the installer chose, restored before the hub starts so
            // the OBD provider reconnects on its own rather than waiting to be
            // told again after every ignition cycle.
            app.telemetry.obd.preferredAddress = app.settings.obdAddress
            // Off unless somebody asked for it. See `simulationEnabled`.
            app.telemetry.simulationAllowed =
                CoreConfig.allowSimulation && app.settings.simulationEnabled
            app.realtime.start()
            if (reportsOnlyOnShift) followShift() else app.telemetry.start()
        }

        // --- Produce --------------------------------------------------------
        loops += serviceScope.launch {
            while (isActive) {
                val snapshot = app.telemetry.snapshot.value
                if (reporting.value && snapshot.hasPosition) repository.enqueueFrame(snapshot)
                updateNotification()
                delay(app.telemetry.intervalMs)
            }
        }

        // --- Upload ---------------------------------------------------------
        //
        // Deliberately slower than production. Batching several frames into one
        // request is dramatically cheaper on a mobile connection than one
        // request per fix, and the frames are safe on disk in the meantime.
        loops += serviceScope.launch {
            while (isActive) {
                delay(UPLOAD_INTERVAL_MS)
                if (app.outbox.pendingCount.value > 0) {
                    repository.flushOutbox()
                }
            }
        }

        // --- Heartbeat ------------------------------------------------------
        loops += serviceScope.launch {
            while (isActive) {
                repository.sendHeartbeat()
                app.realtime.ping()
                delay(HEARTBEAT_INTERVAL_MS)
            }
        }

        // --- Odometer -------------------------------------------------------
        //
        // The vehicle's own reading, when there is one.
        //
        // Saarthi derives an odometer from the positions it receives, so a
        // GPS-derived figure needs no help from here — and must not be sent, or
        // a spell out of coverage would be counted twice. See
        // `TerminalRepository.measuredOdometerKm`, which is where that rule
        // lives and why. What this loop carries is the case the server cannot
        // derive: an ECU total read off the vehicle over OBD.
        //
        // Slow on purpose. An odometer four minutes stale is one nobody can tell
        // from a live one, and a truck's data allowance is not spent on it.
        loops += serviceScope.launch {
            while (isActive) {
                delay(ODOMETER_INTERVAL_MS)
                if (!reporting.value) continue
                val odometer = repository.measuredOdometerKm()
                if (odometer != null && odometer > 0.0) {
                    repository.reportOdometer(odometerKm = odometer, source = "OBD")
                }
            }
        }

        // --- State ----------------------------------------------------------
        //
        // A slow poll behind the socket. The socket is what makes an approval
        // arrive in a second; this is what makes it arrive at all when the
        // socket is down, which on a mobile network is often.
        loops += serviceScope.launch {
            while (isActive) {
                delay(STATE_POLL_INTERVAL_MS)
                repository.refresh()
            }
        }

        // --- Live camera (driver's phone only) -------------------------------
        app.liveCamera?.let { camera ->
            loops += LiveCameraDuty(app, camera, reporting, ::cameraBlocker).launchIn(serviceScope)
            // The notification says the camera is live for exactly as long as it is.
            loops += serviceScope.launch { camera.live.collect { updateNotification() } }
            loops += serviceScope.launch {
                withContext(Dispatchers.Main) {
                    ProcessLifecycleOwner.get().lifecycle.currentStateFlow.collect { state ->
                        if (state.isAtLeast(Lifecycle.State.STARTED)) upgradeForCamera()
                    }
                }
            }
        }

        DebugLog.info("service", "Terminal service loops started")
    }

    /**
     * Run the sensors only while the driver's shift is approved.
     *
     * Driven by the server's own state for this phone, so it starts the moment
     * the fleet approves and stops the moment the shift ends — sign-off, the
     * idle sweep, a rejection or an unpairing alike. Starts stopped, and stays
     * stopped until the server says otherwise: a phone that cannot reach Saarthi
     * has no way to know a shift is approved. Suspends for the life of the
     * service.
     */
    private suspend fun followShift() {
        app.repository.state
            .map { TerminalState.parse(it?.state).onApprovedShift }
            .distinctUntilChanged()
            .collect { onShift ->
                reporting.value = onShift
                if (onShift) app.telemetry.start() else app.telemetry.stop()
                updateNotification()
                DebugLog.info(TAG, if (onShift) "Shift approved: reporting" else "Off shift: not reporting")
            }
    }

    override fun onDestroy() {
        loops.forEach { it.cancel() }
        loops.clear()
        serviceScope.launch { app.telemetry.stop() }
        // The application's scope, because this service's is cancelled next and
        // the lens must be released either way.
        app.liveCamera?.let { camera -> app.scope.launch { camera.stop() } }
        app.realtime.stop()
        serviceScope.cancel()
        DebugLog.info("service", "Terminal service stopped")
        super.onDestroy()
    }

    // -----------------------------------------------------------------------
    // Notification
    // -----------------------------------------------------------------------

    private fun buildNotification(): Notification {
        val registration = app.identity.pairedRegistration
        val cameraChannel = app.liveCamera?.live?.value

        val open = PendingIntent.getActivity(
            this,
            0,
            Intent(this, app.mainActivity).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_IMMUTABLE,
        )

        val stop = PendingIntent.getService(
            this,
            1,
            Intent(this, TerminalService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE,
        )

        return NotificationCompat.Builder(this, SaarthiApp.SERVICE_CHANNEL_ID)
            .setSmallIcon(app.notificationIcon)
            .setContentTitle(getString(R.string.service_title))
            .setContentText(
                when {
                    registration == null -> getString(R.string.service_text_unpaired)
                    // The privacy notice must not claim reporting that is not happening.
                    !reporting.value -> getString(R.string.service_text_off_shift, registration)
                    // Nor hide a camera that is live.
                    cameraChannel == CABIN_CHANNEL -> getString(R.string.service_text_camera_cabin, registration)
                    cameraChannel != null -> getString(R.string.service_text_camera_road, registration)
                    else -> getString(R.string.service_text_paired, registration)
                },
            )
            .setContentIntent(open)
            // Offered even in kiosk deployments. A person must always be able to
            // stop a device from reporting their location, and hiding the control
            // because a fleet would rather they could not is not a decision this
            // app makes.
            .addAction(0, getString(R.string.service_action_stop), stop)
            .setOngoing(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    private fun updateNotification() {
        runCatching {
            val manager = getSystemService(Context.NOTIFICATION_SERVICE)
                as android.app.NotificationManager
            manager.notify(NOTIFICATION_ID, buildNotification())
        }
    }

    companion object {
        private const val TAG = "TerminalService"

        const val ACTION_STOP = "com.saarthi.terminal.STOP"
        private const val NOTIFICATION_ID = 4201

        /** Channel 2 is the cabin-facing camera; channel 1 faces the road. */
        private const val CABIN_CHANNEL = 2

        /** Matches `DEVICE_HEARTBEAT_INTERVAL_SECONDS` in `packages/shared`. */
        private const val HEARTBEAT_INTERVAL_MS = 30_000L
        private const val UPLOAD_INTERVAL_MS = 20_000L
        private const val STATE_POLL_INTERVAL_MS = 30_000L

        /**
         * How often a measured odometer is pushed to Saarthi.
         *
         * Four minutes. The server derives its own figure from the positions it
         * receives, so this exists solely for the case derivation cannot cover:
         * an ECU total from a fitted OBD adapter, which is the vehicle's real
         * mileage rather than an accumulation with gaps in it.
         */
        private const val ODOMETER_INTERVAL_MS = 240_000L

        fun start(context: Context) {
            val intent = Intent(context, TerminalService::class.java)
            context.startForegroundService(intent)
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, TerminalService::class.java))
        }
    }
}
