package com.saarthi.owner.video

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LiveRetryTest {

    @Test
    fun `a starting phone is waited for longer than a camera on its way back`() {
        assertEquals(LiveRetry.START_WAIT_MS, LiveRetry.streamWaitMs(starting = true))
        assertEquals(LiveRetry.STREAM_WAIT_MS, LiveRetry.streamWaitMs(starting = false))
        assertTrue(LiveRetry.STREAM_WAIT_MS < LiveRetry.START_WAIT_MS)
    }

    @Test
    fun `the wait ends by naming who did not send`() {
        assertEquals(LiveFailure.PHONE_NOT_STARTED, LiveRetry.notStreaming(starting = true))
        assertEquals(LiveFailure.NOT_STREAMING, LiveRetry.notStreaming(starting = false))
    }

    @Test
    fun `the wait fits inside the server's default two-minute ticket`() {
        // VIDEO_TICKET_TTL defaults to 120 s; past it the gateway refuses the ticket.
        assertTrue(LiveRetry.START_WAIT_MS < 120_000L)
        assertTrue(LiveRetry.STREAM_WAIT_MS < 120_000L)
    }

    @Test
    fun `a steady picture starts the count of drops again`() {
        assertEquals(1, LiveRetry.dropsInARow(before = 3, playedForMs = LiveRetry.STEADY_PLAY_MS))
        assertEquals(1, LiveRetry.dropsInARow(before = 0, playedForMs = 10 * 60_000L))
    }

    @Test
    fun `a picture lost soon after it came adds to the count`() {
        assertEquals(1, LiveRetry.dropsInARow(before = 0, playedForMs = 1_000L))
        assertEquals(3, LiveRetry.dropsInARow(before = 2, playedForMs = LiveRetry.STEADY_PLAY_MS - 1))
    }

    @Test
    fun `a lost picture is reopened after a short pause`() {
        assertEquals(LiveRetry.RECONNECT_PAUSE_MS, LiveRetry.reconnectPauseMs(dropsInARow = 1, sinceLastOpenMs = 60_000L))
    }

    @Test
    fun `reopening keeps well inside the server's ten opens a minute`() {
        // Lost two seconds after it opened: wait out the rest of the interval.
        assertEquals(8_000L, LiveRetry.reconnectPauseMs(dropsInARow = 2, sinceLastOpenMs = 2_000L))
        assertTrue(60_000L / LiveRetry.MIN_REOPEN_INTERVAL_MS <= 6)
    }

    @Test
    fun `a stream that keeps falling over is left to the owner`() {
        val last = LiveRetry.MAX_DROPS_IN_A_ROW
        assertEquals(LiveRetry.RECONNECT_PAUSE_MS, LiveRetry.reconnectPauseMs(last, sinceLastOpenMs = 60_000L))
        assertNull(LiveRetry.reconnectPauseMs(last + 1, sinceLastOpenMs = 60_000L))
    }

    @Test
    fun `quick drops in a row end the reconnecting, a steady picture in between does not`() {
        var drops = 0
        var reopened = 0
        repeat(10) {
            drops = LiveRetry.dropsInARow(drops, playedForMs = 3_000L)
            if (LiveRetry.reconnectPauseMs(drops, sinceLastOpenMs = 60_000L) != null) reopened++
        }
        assertEquals(LiveRetry.MAX_DROPS_IN_A_ROW, reopened)

        drops = 0
        reopened = 0
        repeat(10) {
            drops = LiveRetry.dropsInARow(drops, playedForMs = LiveRetry.STEADY_PLAY_MS + 1)
            if (LiveRetry.reconnectPauseMs(drops, sinceLastOpenMs = 60_000L) != null) reopened++
        }
        assertEquals(10, reopened)
    }
}
