package com.saarthi.vahak

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.platform.LocalContext

/** The manifest entry other apps send a place to. */
private const val SHARED_PLACES_ALIAS = "com.saarthi.vahak.SharedPlaces"

/**
 * Whether other apps may offer Vahak for a place.
 *
 * Only while a driver is signed in: to anybody else a map pin opened in Vahak
 * would do nothing, and Vahak would sit in their share sheet for no reason.
 */
@Composable
internal fun SharedPlacesDoor(open: Boolean) {
    val context = LocalContext.current.applicationContext
    LaunchedEffect(open) { context.setSharedPlaces(open) }
}

private fun Context.setSharedPlaces(open: Boolean) {
    val alias = ComponentName(packageName, SHARED_PLACES_ALIAS)
    val wanted = if (open) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
    if (packageManager.getComponentEnabledSetting(alias) == wanted) return
    packageManager.setComponentEnabledSetting(alias, wanted, PackageManager.DONT_KILL_APP)
}
