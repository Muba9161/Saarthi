package com.saarthi.driver.ui.start

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.core.content.ContextCompat
import com.saarthi.core.service.TerminalService
import com.saarthi.core.util.DebugLog
import com.saarthi.driver.ui.DriverViewModel.Stage

/**
 * What the phone needs while its person is driving, and only then.
 *
 * Everybody opens the same app, so nothing is asked for at launch: an owner
 * looking at their fleet is never asked to share where their own phone is.
 * Somebody on the way to a vehicle is asked for location and the notification
 * that says it is shared; the camera and Bluetooth are asked for by the
 * scanner and the adapter, on the tap that needs them.
 */
@Composable
internal fun ShiftAccess(stage: Stage) {
    val context = LocalContext.current
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        reportIfAllowed(context)
    }

    val driving = stage.isDriving()
    // Out of signal, or behind the retired lock: a shift may well be on, so whatever was allowed before carries on.
    val undecided = stage is Stage.Unreachable || stage is Stage.Locked
    LaunchedEffect(driving, undecided) {
        when {
            driving -> {
                val missing = wanted().filterNot(context::holds)
                if (missing.isEmpty()) reportIfAllowed(context) else launcher.launch(missing.toTypedArray())
            }
            undecided -> reportIfAllowed(context)
        }
    }

    // A map a driver has to wake to read is a map they read at the worst
    // possible moment. Released by the system as soon as the app is not in front.
    val view = LocalView.current
    val onShift = stage is Stage.Driving
    DisposableEffect(view, onShift) {
        view.keepScreenOn = onShift
        onDispose { view.keepScreenOn = false }
    }
}

/** On the way to a vehicle, waiting for one, or in one. Riding along is not driving. */
private fun Stage.isDriving(): Boolean = when (this) {
    is Stage.ChooseVehicle, is Stage.Selfie, is Stage.AwaitingApproval, is Stage.Rejected, is Stage.Driving -> true
    else -> false
}

private fun wanted(): List<String> = buildList {
    add(Manifest.permission.ACCESS_FINE_LOCATION)
    add(Manifest.permission.ACCESS_COARSE_LOCATION)
    // The reporting notice is the app's privacy disclosure: a driver who never
    // sees it has not been told what their phone is doing.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) add(Manifest.permission.POST_NOTIFICATIONS)
}

/**
 * Started only once location is available. A location foreground service
 * without the permission is a service reporting nothing behind a notification
 * that claims otherwise.
 */
private fun reportIfAllowed(context: Context) {
    val location = context.holds(Manifest.permission.ACCESS_FINE_LOCATION) ||
        context.holds(Manifest.permission.ACCESS_COARSE_LOCATION)
    DebugLog.info("permissions", "location=$location")
    if (location) TerminalService.start(context)
}

private fun Context.holds(permission: String): Boolean =
    ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED
