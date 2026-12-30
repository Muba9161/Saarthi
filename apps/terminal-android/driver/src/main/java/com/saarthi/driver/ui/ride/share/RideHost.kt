package com.saarthi.driver.ui.ride.share

import kotlinx.coroutines.flow.StateFlow

/**
 * Whoever the ride-along screens are being shown for: a driver between shifts,
 * or a Personal account holder on the owner's side. The screens are the same.
 */
interface RideHost {
    val sharing: RideShareActions
    val busy: StateFlow<Boolean>

    /** The last refusal, in the server's own words. */
    val error: StateFlow<String?>

    fun clearError()

    /** Back to where riding along was chosen. */
    fun leaveRide()
}
