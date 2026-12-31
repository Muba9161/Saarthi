package com.saarthi.vahak

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.saarthi.core.ui.TerminalViewModel
import com.saarthi.design.Ease
import com.saarthi.design.Garland
import com.saarthi.design.Saarthi
import com.saarthi.design.splash.SplashScreen
import com.saarthi.design.splash.splashLift
import com.saarthi.driver.ui.DriverRoot
import com.saarthi.driver.ui.DriverViewModel
import com.saarthi.driver.ui.ride.share.RideAlongHost
import com.saarthi.driver.ui.ride.share.RideAlongViewModel
import com.saarthi.driver.ui.update.AppUpdateHost
import com.saarthi.owner.data.AccountType
import com.saarthi.owner.data.SessionStore
import com.saarthi.owner.ui.OwnerRoot
import com.saarthi.owner.ui.festive.FestiveBand
import com.saarthi.owner.ui.festive.FestiveBandHeight
import com.saarthi.owner.ui.shell.AppDoors
import com.saarthi.owner.ui.shell.LocalAppDoors
import com.saarthi.phone.Language

/** Which half of Vahak is on show. */
private enum class Side { SPLASH, OWNER, DRIVER }

/**
 * The whole of Vahak: the splash, then the side the signed-in account belongs
 * to. Signed out, the driver's side shows the one way in for everybody.
 *
 * Nothing here is remembered as a choice. An account kept on the owner's side
 * opens the owner's screens, and any other the driver's, so the app always
 * comes back to where the person left it.
 */
@Composable
fun VahakRoot(app: VahakApp, driver: DriverViewModel) {
    val owner = app.owner
    val account by owner.session.account.collectAsStateWithLifecycle()
    val stage by driver.stage.collectAsStateWithLifecycle()
    val driverSignedIn = stage !is DriverViewModel.Stage.SignedOut && stage !is DriverViewModel.Stage.Restoring

    var opened by rememberSaveable { mutableStateOf(false) }
    var ownerRestored by rememberSaveable { mutableStateOf(false) }
    var splashDone by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        // Offline is not signed out: the remembered account stays, and its
        // screens say they cannot reach Saarthi until the connection returns.
        if (!ownerRestored && owner.session.account.value != null) runCatching { owner.api.restore() }
        ownerRestored = true
    }
    // The splash plays to its end however fast the restore, so it is a brand
    // moment rather than a flicker, and then waits for as long as that takes.
    if (opened && ownerRestored && (account != null || stage !is DriverViewModel.Stage.Restoring)) splashDone = true

    // Today's festival for the splash, the way in and the owner's screens. A driver's screens keep their own.
    val language = Language.spoken(LocalContext.current)
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(driverSignedIn, language) {
        if (!driverSignedIn) lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { owner.festive.keepCurrent(language) }
    }
    val look by owner.festive.look.collectAsStateWithLifecycle()
    val garland = look?.kit?.takeIf { it.motif != null }?.let { kit ->
        Garland(FestiveBandHeight) {
            FestiveBand(kit, Modifier.align(Alignment.TopCenter).windowInsetsPadding(WindowInsets.statusBars))
        }
    }

    // Not while it is still finding out who is signed in: an entry switched off and on again at every launch.
    if (account != null || stage !is DriverViewModel.Stage.Restoring) SharedPlacesDoor(open = driverSignedIn)

    // Riding along as an owner: their share outlives the screens it was started from, and ends with their session.
    val ride: RideAlongViewModel = viewModel()
    LaunchedEffect(account?.userId, account?.organizationId) { if (account != null) ride.signedIn() else ride.signedOut() }

    val side = when {
        !splashDone -> Side.SPLASH
        account != null -> Side.OWNER
        else -> Side.DRIVER
    }
    val reduced = Saarthi.reducedMotion
    Box(Modifier.fillMaxSize()) {
        AnimatedContent(
            targetState = side,
            transitionSpec = {
                if (initialState == Side.SPLASH) {
                    splashLift(reduced)
                } else {
                    fadeIn(tween(550, easing = Ease.out)) togetherWith fadeOut(tween(220))
                }
            },
            label = "vahak-side",
        ) { shown ->
            when (shown) {
                Side.SPLASH -> SplashScreen(garland, opening = !opened, onOpened = { opened = true })
                Side.OWNER -> account?.let { OwnerSideHost(app, driver, ride, it, garland) }
                Side.DRIVER -> {
                    // Made only here: the cockpit's model reads the vehicle this phone is paired to.
                    val cockpit: TerminalViewModel = viewModel()
                    DriverRoot(driver, cockpit, app.driver.preferences, garland)
                }
            }
        }

        // A newer Vahak, offered over whichever screen is up, after the splash.
        if (splashDone) AppUpdateHost()
    }
}

/** The owner's screens, with the doors this app can open for them: the driver's screens and riding along. */
@Composable
private fun OwnerSideHost(
    app: VahakApp,
    driver: DriverViewModel,
    ride: RideAlongViewModel,
    account: SessionStore.Account,
    garland: Garland?,
) {
    val session = app.owner.session
    val busy by driver.busy.collectAsStateWithLifecycle()
    val problem by driver.error.collectAsStateWithLifecycle()
    val drivesOnly = account.accountType == AccountType.DRIVER_ONLY

    val openDriverScreens: () -> Unit = {
        // The token works once, so never two tries at the same time.
        if (!driver.busy.value) session.refreshToken?.let { token -> driver.openFor(token, onTaken = session::clear) }
    }

    // A driver, and nothing else, for the business they just picked: their screens are the other side's.
    LaunchedEffect(account.organizationId, drivesOnly) { if (drivesOnly && !account.paused) openDriverScreens() }

    val mayRideAlong by ride.allowed.collectAsStateWithLifecycle()
    val rideStage by ride.stage.collectAsStateWithLifecycle()

    val doors = remember(account.drives, drivesOnly, mayRideAlong, rideStage != null, busy, problem) {
        AppDoors(
            rideAlong = if (mayRideAlong || rideStage != null) ride::show else null,
            sharingRide = rideStage is DriverViewModel.Stage.Sharing,
            driverScreens = if (account.drives || drivesOnly) openDriverScreens else null,
            opening = busy,
            problem = problem,
        )
    }
    if (drivesOnly && !account.paused && problem == null) {
        // On the way over; the gate below shows only if that failed.
        SplashScreen(garland, opening = false)
        return
    }
    CompositionLocalProvider(LocalAppDoors provides doors) {
        Box(Modifier.fillMaxSize()) {
            OwnerRoot(app.owner, account)
            RideAlongHost(ride)
        }
    }
}
