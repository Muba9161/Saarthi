package com.saarthi.owner.video

/**
 * How long a live view waits for a camera, and when it opens itself again.
 *
 * Plain arithmetic, free of WebRTC and Android, so it is tested on the JVM;
 * [LiveViewSession] and [LiveViewer] do the waiting.
 */
internal object LiveRetry {

    /**
     * How long to wait for a driver's phone to start streaming. Its command
     * arrives over the device socket in a second or two, and the stream
     * connects in a few more; a phone that is offline never will.
     */
    const val START_WAIT_MS = 45_000L

    /**
     * How long to wait for a camera nobody asked to start when the gateway
     * says it is not streaming: one on its way back. An ESP32-CAM re-publishes
     * a few seconds after its stream breaks, a driver's phone once its signal
     * returns; one that is switched off never will, and the owner should hear
     * so in reasonable time. Inside the ticket's life, so the same ticket
     * serves the whole wait.
     */
    const val STREAM_WAIT_MS = 30_000L

    /** Between offers while waiting. The same offer is good for every attempt. */
    const val OFFER_RETRY_MS = 3_000L

    /** The pause before a lost picture is reopened, which is also its chance to come back by itself. */
    const val RECONNECT_PAUSE_MS = 2_000L

    /**
     * Saarthi rate-limits opening a view (ten a minute), and a camera that
     * keeps dropping must not use that up: an automatic reopen comes no sooner
     * than this after the last open, which leaves room for the owner's own Try again.
     */
    const val MIN_REOPEN_INTERVAL_MS = 10_000L

    /** How long a picture must play for its loss to count as new trouble rather than the same trouble again. */
    const val STEADY_PLAY_MS = 15_000L

    /**
     * Pictures lost in a row, each after playing less than [STEADY_PLAY_MS],
     * that are reopened. One more and the view stops and leaves it to the
     * owner: a stream that connects and falls over at once would otherwise
     * reopen for ever, a line in the access log each time.
     */
    const val MAX_DROPS_IN_A_ROW = 3

    /** How long the gateway's "not streaming" is waited out. */
    fun streamWaitMs(starting: Boolean): Long = if (starting) START_WAIT_MS else STREAM_WAIT_MS

    /** What the owner is told when that wait runs out. */
    fun notStreaming(starting: Boolean): LiveFailure =
        if (starting) LiveFailure.PHONE_NOT_STARTED else LiveFailure.NOT_STREAMING

    /** Pictures lost in a row, counting this one, which played for [playedForMs]. A steady one starts the count again. */
    fun dropsInARow(before: Int, playedForMs: Long): Int = if (playedForMs >= STEADY_PLAY_MS) 1 else before + 1

    /**
     * How long to pause before opening a new session for a lost picture, or
     * null to stop and leave it to the owner's Try again.
     */
    fun reconnectPauseMs(dropsInARow: Int, sinceLastOpenMs: Long): Long? {
        if (dropsInARow > MAX_DROPS_IN_A_ROW) return null
        return maxOf(RECONNECT_PAUSE_MS, MIN_REOPEN_INTERVAL_MS - sinceLastOpenMs)
    }
}
