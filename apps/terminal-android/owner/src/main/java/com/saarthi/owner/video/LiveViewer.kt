package com.saarthi.owner.video

import android.os.SystemClock
import com.saarthi.owner.network.CamerasApi
import com.saarthi.owner.video.LiveViewSession.State
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import org.webrtc.SurfaceViewRenderer

/**
 * One camera on screen, for as long as the screen shows it.
 *
 * A [LiveViewSession] is one ticket and one line in the access log, and its
 * picture, once lost, stays lost: the gateway drops every viewer when the
 * camera's stream breaks, and the ticket that opened the view has usually
 * expired by then. So this is what the screen holds. When a picture that was
 * playing stops, it opens the next session by itself, which waits for the
 * camera to come back, and the owner need not keep pressing Try again. When
 * it gives up, or the picture never came, it ends the session at once, so the
 * log stops counting a view nobody can see, shows why, and waits for Try
 * again: one more session, like every reconnection.
 *
 * Runs on the main thread: [watch] in the screen's effect, [retry] and
 * [close] from the screen itself.
 */
class LiveViewer(
    private val video: LiveVideo,
    private val cameras: CamerasApi,
    private val cameraId: String,
) {

    private val _state = MutableStateFlow<State>(State.Connecting)
    val state: StateFlow<State> = _state.asStateFlow()

    /** Try again, pressed. Conflated: pressing twice before it is handled asks once. */
    private val retries = Channel<Unit>(Channel.CONFLATED)

    /** The session on screen. */
    private var current: LiveViewSession? = null

    /** The lost session [current] replaces, kept open only until [current] is recorded. */
    private var previous: LiveViewSession? = null

    /** From a lost picture until the next one plays; whatever the sessions say meanwhile reads as reconnecting. */
    private var reconnecting = false
    private var dropsInARow = 0
    private var lastOpenAt = 0L

    /** Open the camera again after a failure. */
    fun retry() {
        retries.trySend(Unit)
    }

    /** Show the camera in [renderer] until cancelled, reconnecting when the picture is lost. */
    suspend fun watch(renderer: SurfaceViewRenderer): Nothing {
        while (true) {
            val failure = playNext(renderer)
            if (failure == null) {
                // Lost, and worth another session; this one stays open until that is recorded.
                previous = current
                continue
            }
            // Given up. Ended now, so the access log stops counting a view nobody can see.
            current?.close()
            reconnecting = false
            // A press from before this failure is not an answer to it.
            retries.tryReceive()
            _state.value = failure
            retries.receive()
            dropsInARow = 0
        }
    }

    /** The screen is going: end every session still open. Safe to call more than once. */
    fun close() {
        previous?.close()
        current?.close()
    }

    /**
     * Open the next session, play it, and follow it. Returns the failure to
     * show, or null when a picture that played was lost and the next session
     * should take over.
     */
    private suspend fun playNext(renderer: SurfaceViewRenderer): State.Failed? = coroutineScope {
        val session = LiveViewSession(video, cameras, cameraId)
        current = session
        // Failures are left to [follow], which decides whether the owner sees one.
        val shown = launch {
            session.state.collect { state ->
                when {
                    state is State.Failed -> Unit
                    reconnecting && state != State.Playing -> _state.value = State.Reconnecting
                    else -> _state.value = state
                }
            }
        }
        try {
            lastOpenAt = SystemClock.elapsedRealtime()
            // The next session is recorded before the lost one ends, so Saarthi
            // never sees a moment with nobody watching: for a driver's phone that
            // moment is a STOP command, and the new view would open on a camera
            // being switched off.
            val opened = try {
                session.open()
            } finally {
                previous?.close()
                previous = null
            }
            if (opened) {
                // A frame from the lost picture under a Live tag would be a lie.
                renderer.clearImage()
                session.play(renderer)
            }
            follow(session)
        } finally {
            shown.cancel()
        }
    }

    /**
     * Wait while [session] plays. A connection that drops and comes back by
     * itself during the pause is kept.
     */
    private suspend fun follow(session: LiveViewSession): State.Failed? {
        while (true) {
            val settled = session.state.first { it == State.Playing || it is State.Failed }
            val playingSince = SystemClock.elapsedRealtime()
            if (settled == State.Playing) reconnecting = false
            val lost = session.state.first { it is State.Failed } as State.Failed

            // Only a picture that played is worth another session; one that never came says why.
            if (!session.played) return lost
            val playedFor = if (settled == State.Playing) SystemClock.elapsedRealtime() - playingSince else 0L
            dropsInARow = LiveRetry.dropsInARow(dropsInARow, playedFor)
            val pause = LiveRetry.reconnectPauseMs(dropsInARow, SystemClock.elapsedRealtime() - lastOpenAt)
                ?: return lost

            reconnecting = true
            _state.value = State.Reconnecting
            withTimeoutOrNull(pause) { session.state.first { it == State.Playing } } ?: return null
        }
    }
}
