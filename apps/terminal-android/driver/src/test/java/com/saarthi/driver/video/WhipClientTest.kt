package com.saarthi.driver.video

import org.junit.Assert.assertEquals
import org.junit.Test

class WhipClientTest {

    @Test
    fun `a relative Location is resolved against the ingest endpoint`() {
        assertEquals(
            "https://video.example/cam/whip/session/abc",
            WhipClient.resolveResource("https://video.example/cam/whip", "/cam/whip/session/abc"),
        )
    }

    @Test
    fun `an absolute Location is used as it is`() {
        assertEquals(
            "https://other.example/s/1",
            WhipClient.resolveResource("https://video.example/cam/whip", "https://other.example/s/1"),
        )
    }

    @Test
    fun `a missing Location closes at the endpoint`() {
        assertEquals(
            "https://video.example/cam/whip",
            WhipClient.resolveResource("https://video.example/cam/whip", null),
        )
    }

    @Test
    fun `a refused ticket is named as a refusal`() {
        assertEquals(
            "Saarthi refused this phone's stream ticket at the video gateway.",
            WhipClient.refusalMessage(401),
        )
        assertEquals("The video gateway returned 502.", WhipClient.refusalMessage(502))
    }
}
