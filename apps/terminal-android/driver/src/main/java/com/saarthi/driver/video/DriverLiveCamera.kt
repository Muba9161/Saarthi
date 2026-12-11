package com.saarthi.driver.video

import android.content.Context
import com.saarthi.core.network.PublishConstraintsDto
import com.saarthi.core.network.SaarthiApi
import com.saarthi.core.network.endPublishing
import com.saarthi.core.network.keepPublishing
import com.saarthi.core.network.publishTicket
import com.saarthi.core.util.DebugLog
import com.saarthi.core.video.LensClaim
import com.saarthi.core.video.LiveCamera
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

/**
 * The driver's phone as a camera the owner opens in Saarthi.
 *
 * Started and stopped by the reporting service, which carries out Saarthi's
 * START_CAMERA and STOP_CAMERA and enforces the approved shift (see
 * `LiveCameraDuty`). This runs one stream's life:
 *
 *     ticket -> open the lens -> publish -> keep-alive ... -> close
 *
 * Saarthi is asked for the ticket *before* the lens opens, so a phone that is
 * refused (off shift, camera switched off) never turns its camera on.
 *
 * It stops by itself once two keep-alives in a row report nobody watching: the
 * STOP command can be lost on a mobile network, and a stream nobody watches is
 * the driver's data allowance spent for nothing.
 */
internal class DriverLiveCamera(
    context: Context,
    private val api: SaarthiApi,
    private val scope: CoroutineScope,
) : LiveCamera {

    private val publisher by lazy { PhonePublisher(context) }

    private val _live = MutableStateFlow<Int?>(null)
    override val live: StateFlow<Int?> = _live.asStateFlow()

    private val lock = Mutex()
    private var running: Job? = null
    private var runningChannel: Int? = null
    private var lensWatch: Job? = null

    override suspend fun start(channel: Int): String? {
        val outcome = CompletableDeferred<String?>()
        lock.withLock {
            if (running?.isActive == true && runningChannel == channel) return null
            running?.cancelAndJoin()
            runningChannel = channel
            watchLens()
            running = scope.launch { stream(channel, outcome) }
        }
        return withTimeoutOrNull(START_TIMEOUT_MS) { outcome.await() }
            ?: "The camera did not connect within a minute."
    }

    override suspend fun stop() {
        lock.withLock {
            running?.cancelAndJoin()
            running = null
            runningChannel = null
        }
    }

    /** Give the lens to a screen taking a photo, and take it back after. */
    private fun watchLens() {
        if (lensWatch?.isActive == true) return
        lensWatch = scope.launch {
            LensClaim.holding.map { it > 0 }.distinctUntilChanged().collect { held -> publisher.setPaused(held) }
        }
    }

    /** One owner request, retried through a dead spot, until stopped or unwatched. */
    private suspend fun stream(channel: Int, outcome: CompletableDeferred<String?>) {
        var failures = 0
        var lensOpen = false
        val openLens = { constraints: PublishConstraintsDto ->
            if (!lensOpen) {
                publisher.openCamera(
                    channel,
                    PhonePublisher.Format(constraints.maxWidth, constraints.maxHeight, constraints.maxFrameRate),
                )
                lensOpen = true
                // The notification says "live" from the moment the lens opens.
                _live.value = channel
            }
        }
        try {
            while (true) {
                val ending = try {
                    publishOnce(channel, openLens) {
                        failures = 0
                        outcome.complete(null)
                    }
                } catch (cancelled: CancellationException) {
                    throw cancelled
                } catch (final: Final) {
                    outcome.complete(final.message)
                    return
                } catch (failure: Exception) {
                    failures += 1
                    DebugLog.warn(TAG, "Camera stream failed (attempt $failures): ${failure.message}")
                    if (failures >= MAX_ATTEMPTS) {
                        outcome.complete(failure.message ?: "The camera could not start.")
                        return
                    }
                    Ending.LOST
                }
                if (ending == Ending.FINISHED) return
                delay((RETRY_BASE_MS shl failures).coerceAtMost(RETRY_MAX_MS))
            }
        } finally {
            outcome.complete("The camera was stopped before it connected.")
            withContext(NonCancellable) {
                publisher.closeCamera()
                _live.value = null
            }
        }
    }

    private enum class Ending { LOST, FINISHED }

    /** A refusal no retry will change. */
    private class Final(message: String) : Exception(message)

    /** Publish once, and hold it until it drops or nobody is watching. */
    private suspend fun publishOnce(
        channel: Int,
        openLens: (PublishConstraintsDto) -> Unit,
        onLive: () -> Unit,
    ): Ending {
        val ticket = try {
            api.publishTicket(channel)
        } catch (refused: SaarthiApi.Failure.Refused) {
            throw Final(refused.message)
        } catch (gone: SaarthiApi.Failure.Unauthenticated) {
            throw Final(gone.message)
        }

        var stream: PhonePublisher.Stream? = null
        try {
            if (ticket.simulated) {
                throw Final("This Saarthi server has no video gateway set up, so the camera has nowhere to stream.")
            }
            try {
                openLens(ticket.constraints)
                stream = publisher.publish(ticket)
            } catch (refusal: WhipClient.Refusal) {
                if (!refusal.retry) throw Final(refusal.message)
                throw refusal
            }
            onLive()
            DebugLog.info(TAG, "Camera live on channel $channel")
            return hold(stream, ticket.sessionId)
        } finally {
            withContext(NonCancellable) {
                stream?.close()
                runCatching { api.endPublishing(ticket.sessionId) }
            }
        }
    }

    private suspend fun hold(stream: PhonePublisher.Stream, sessionId: String): Ending {
        var unwatched = 0
        while (true) {
            if (withTimeoutOrNull(KEEPALIVE_INTERVAL_MS) { stream.lost.await() } != null) return Ending.LOST
            val reply = try {
                api.keepPublishing(sessionId)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (closed: SaarthiApi.Failure.Refused) {
                // Saarthi has ended the session; the camera has no business staying on.
                return Ending.FINISHED
            } catch (gone: SaarthiApi.Failure.Unauthenticated) {
                return Ending.FINISHED
            } catch (offline: Exception) {
                // No signal for the keep-alive is not a reason to stop: the
                // stream may still be reaching the gateway, which times out on
                // its own if it is not.
                null
            }
            unwatched = if (reply?.viewers == 0) unwatched + 1 else 0
            if (unwatched >= UNWATCHED_LIMIT) {
                DebugLog.info(TAG, "Nobody watching; camera stopping")
                return Ending.FINISHED
            }
        }
    }

    private companion object {
        const val TAG = "LiveCamera"

        /** Matches the server's keep-alive grace of two minutes, with room to spare. */
        const val KEEPALIVE_INTERVAL_MS = 30_000L

        /** Two keep-alives with nobody watching: a minute. */
        const val UNWATCHED_LIMIT = 2

        /** Attempts in a row before giving up; a reconnect that works resets the count. */
        const val MAX_ATTEMPTS = 4
        const val RETRY_BASE_MS = 2_000L
        const val RETRY_MAX_MS = 30_000L

        /** How long a START waits to report how it went. The stream carries on regardless. */
        const val START_TIMEOUT_MS = 60_000L
    }
}
