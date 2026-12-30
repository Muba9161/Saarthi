package com.saarthi.driver.ui.ride.share

import android.app.Application
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.saarthi.core.ui.Language
import com.saarthi.core.util.DebugLog
import com.saarthi.design.Ease
import com.saarthi.design.Saarthi
import com.saarthi.design.page
import com.saarthi.driver.DriverApp
import com.saarthi.driver.R
import com.saarthi.driver.network.DriverApi
import com.saarthi.driver.network.RideSharesApi
import com.saarthi.driver.ride.NamedContactsStore
import com.saarthi.driver.ride.RideLocationService
import com.saarthi.driver.ui.DriverViewModel.Stage
import com.saarthi.driver.ui.ride.RideAccess
import com.saarthi.driver.ui.ride.RideReporting
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/**
 * Riding along from the owner's side of Vahak.
 *
 * A Personal account holder in a cab or a friend's car shares the ride with
 * family exactly as a driver does: the same screens, the same share, the same
 * reporting service. Their session stays where it is, on the owner's side, so
 * they never leave their own app; the ride opens over it and can be put away
 * while it is still being shared.
 */
class RideAlongViewModel(application: Application) : AndroidViewModel(application), RideHost {

    private val shares = RideSharesApi(DriverApp.from(application).ownerSide.calls)
    private val access = RideAccess(shares)

    private val _stage = MutableStateFlow<Stage?>(null)

    /** Where the ride is, or null while there is none. */
    val stage: StateFlow<Stage?> = _stage.asStateFlow()

    private val _open = MutableStateFlow(false)

    /** Whether the ride is on screen. A ride put away is still being shared. */
    val open: StateFlow<Boolean> = _open.asStateFlow()

    private val _settled = MutableStateFlow(false)

    /** True once Saarthi has said whether a share is still on from before. */
    val settled: StateFlow<Boolean> = _settled.asStateFlow()

    /** Whether the server lets this account ride along. */
    val allowed: StateFlow<Boolean> = access.allowed

    private val _busy = MutableStateFlow(false)
    override val busy: StateFlow<Boolean> = _busy.asStateFlow()

    private val _error = MutableStateFlow<String?>(null)
    override val error: StateFlow<String?> = _error.asStateFlow()

    override val sharing: RideShareActions = RideShareActions(
        shares = shares,
        access = access,
        named = NamedContactsStore(application),
        scope = viewModelScope,
        shown = { _stage.value },
        show = { _stage.value = it },
        busy = _busy,
        attempt = ::attempt,
        leave = { close() },
        notAllowed = { refused ->
            access.refused()
            _error.value = refused.message
        },
    )

    /**
     * Somebody signed in: may they ride along, and is a share still on from
     * before the app was closed? The share comes back put away, so opening the
     * app is not an interruption; Home says it is on.
     */
    fun signedIn() {
        viewModelScope.launch {
            // Another account, or another business on the same one: the last answer was not about this one.
            access.forget()
            access.check()
            if (_stage.value == null) _stage.value = sharing.openStage()
            _settled.value = true
        }
    }

    /** Nobody is signed in here any more: nothing of the last person's ride stays. */
    fun signedOut() {
        if (_stage.value is Stage.Sharing) RideLocationService.stop(getApplication())
        access.forget()
        close()
        _settled.value = false
    }

    /** Open the ride that is on, or start a new one with the vehicle's number. */
    fun show() {
        _error.value = null
        if (_stage.value == null) _stage.value = Stage.ShareVehicle()
        _open.value = true
    }

    /** Back to the app, with the ride still shared. */
    fun putAway() {
        _open.value = false
    }

    override fun leaveRide() = close()

    override fun clearError() {
        _error.value = null
    }

    private fun close() {
        _open.value = false
        _stage.value = null
        _error.value = null
    }

    private fun attempt(block: suspend () -> Unit) {
        viewModelScope.launch {
            _busy.value = true
            _error.value = null
            try {
                block()
            } catch (failure: DriverApi.Failure) {
                _error.value = failure.message
            } catch (failure: Exception) {
                DebugLog.warn(TAG, "Unexpected failure: ${failure.message}")
                _error.value = Language.wrap(getApplication()).getString(R.string.error_generic)
            } finally {
                _busy.value = false
            }
        }
    }

    private companion object {
        const val TAG = "ride-along"
    }
}

/**
 * The ride, over the owner's screens while it is open. Kept in place while put
 * away as well: the phone reports for exactly as long as the share is on.
 */
@Composable
fun RideAlongHost(ride: RideAlongViewModel) {
    val stage by ride.stage.collectAsState()
    val open by ride.open.collectAsState()
    val settled by ride.settled.collectAsState()

    RideReporting(share = (stage as? Stage.Sharing)?.share, settled = settled)

    // Nothing reaches a rider over the live channel, and the only news is that the share ran out of time.
    val sharing = stage is Stage.Sharing
    LaunchedEffect(sharing) {
        if (!sharing) return@LaunchedEffect
        while (true) {
            delay(SHARE_POLL_MS)
            ride.sharing.refresh()
        }
    }

    AnimatedContent(
        targetState = stage?.takeIf { open },
        contentKey = { it?.let { shown -> shown::class } },
        transitionSpec = { fadeIn(tween(350, easing = Ease.out)) togetherWith fadeOut(tween(220)) },
        label = "ride-along",
    ) { shown ->
        if (shown == null) return@AnimatedContent
        Box(Modifier.fillMaxSize().page()) {
            when (shown) {
                is Stage.ShareVehicle -> ShareVehicleScreen(ride, shown.plate)
                is Stage.ShareSetup -> ShareSetupScreen(ride, shown.plate)
                is Stage.Sharing -> {
                    BackHandler(onBack = ride::putAway)
                    SharingScreen(ride, shown)
                }
                is Stage.ShareOver -> ShareOverScreen(ride, shown.share)
                else -> Unit
            }
        }
    }
}

/** How often a shared ride asks whether it is still on. */
internal const val SHARE_POLL_MS = 30_000L
