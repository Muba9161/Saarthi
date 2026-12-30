package com.saarthi.owner.ui.shell

import androidx.compose.runtime.compositionLocalOf

/**
 * What the rest of Vahak offers somebody signed in here, handed in by the app.
 *
 * The owner's side never names the driver's: it draws a door when it is given
 * one, and does without when it is not.
 */
class AppDoors(
    /** Share a ride in somebody else's vehicle with family. Null when this account may not. */
    val rideAlong: (() -> Unit)? = null,
    /** A ride is being shared from this phone right now. */
    val sharingRide: Boolean = false,
    /** The driver's screens, for an owner who also drives. */
    val driverScreens: (() -> Unit)? = null,
    /** On the way to the driver's screens. */
    val opening: Boolean = false,
    /** Why the last try to open them failed. */
    val problem: String? = null,
)

val LocalAppDoors = compositionLocalOf { AppDoors() }
