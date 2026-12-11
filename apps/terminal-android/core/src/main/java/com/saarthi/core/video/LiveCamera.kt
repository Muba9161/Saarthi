package com.saarthi.core.video

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/**
 * A camera on this device that the vehicle's owner can open from Saarthi.
 *
 * Implemented by the driver app, which carries the WebRTC encoder; null on the
 * fitted tablet (see `SaarthiApp.liveCamera`). The reporting service decides
 * *when* it may run: only on an approved shift, and only when asked by a
 * command from Saarthi. This decides *how*.
 */
interface LiveCamera {

    /**
     * The channel being streamed now, or null when the camera is off.
     *
     * The notification reads this, because it is the privacy notice: it has to
     * say the camera is live for exactly as long as it is.
     */
    val live: StateFlow<Int?>

    /**
     * Start streaming [channel] (1 road-facing, 2 cabin-facing).
     *
     * Suspends until the stream connects or the first attempt fails. Returns
     * null on success, or why it could not start, in words the owner's command
     * log can show.
     */
    suspend fun start(channel: Int): String?

    /** Stop streaming and release the lens. Safe to call when already stopped. */
    suspend fun stop()
}

/**
 * Screens on this phone that are using the camera right now.
 *
 * A screen taking a photograph needs the lens a live stream holds. The driver
 * comes first: while any screen holds it the stream pauses its capture (the
 * viewer sees the picture freeze), and it resumes when the screen lets go.
 */
object LensClaim {
    private val holders = MutableStateFlow(0)

    /** Number of screens holding the lens. Zero means the stream may use it. */
    val holding: StateFlow<Int> = holders.asStateFlow()

    fun acquire() = holders.update { it + 1 }

    fun release() = holders.update { (it - 1).coerceAtLeast(0) }
}

/** Hold the lens for as long as the calling screen is on screen. */
@Composable
fun HoldLens() {
    DisposableEffect(Unit) {
        LensClaim.acquire()
        onDispose { LensClaim.release() }
    }
}
