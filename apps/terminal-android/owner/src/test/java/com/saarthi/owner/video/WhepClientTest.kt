package com.saarthi.owner.video

import org.junit.Assert.assertEquals
import org.junit.Test

class WhepClientTest {

    @Test
    fun `a refused ticket reads as refused, not as a broken gateway`() {
        assertEquals(LiveFailure.REFUSED, WhepClient.failureFor(401))
        assertEquals(LiveFailure.REFUSED, WhepClient.failureFor(403))
    }

    @Test
    fun `a path nobody publishes to reads as a camera that is not streaming`() {
        assertEquals(LiveFailure.NOT_STREAMING, WhepClient.failureFor(404))
    }

    @Test
    fun `anything else is a plain failure`() {
        assertEquals(LiveFailure.FAILED, WhepClient.failureFor(400))
        assertEquals(LiveFailure.FAILED, WhepClient.failureFor(500))
        assertEquals(LiveFailure.FAILED, WhepClient.failureFor(503))
    }

    @Test
    fun `a relative Location, as MediaMTX sends, resolves against the endpoint`() {
        assertEquals(
            "https://video.example.test/cam-1/whep/session-9",
            WhepClient.resolveResource("https://video.example.test/cam-1/whep", "/cam-1/whep/session-9"),
        )
    }

    @Test
    fun `an absolute Location is kept as it is`() {
        assertEquals(
            "https://edge.example.test/s/abc",
            WhepClient.resolveResource("https://video.example.test/cam-1/whep", "https://edge.example.test/s/abc"),
        )
    }

    @Test
    fun `no Location leaves the endpoint as the only handle on the session`() {
        val endpoint = "https://video.example.test/cam-1/whep"
        assertEquals(endpoint, WhepClient.resolveResource(endpoint, null))
        assertEquals(endpoint, WhepClient.resolveResource(endpoint, " "))
    }
}
