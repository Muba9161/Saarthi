package com.saarthi.core.voice

import com.saarthi.core.R
import com.saarthi.core.network.SocketMessage
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.Instant

/** When the cab speaks a warning, and what it says. */
class DriverWarningVoiceTest {

    private var now = Instant.parse("2026-12-07T10:00:00Z").toEpochMilli()
    private val voice = DriverWarningVoice { now }

    private fun warning(kind: String, agoMs: Long = 2_000, observed: Double? = null, limit: Double? = null, place: String? = null) =
        DriverWarning(
            kind = kind,
            vehicleId = "vehicle",
            occurredAt = Instant.ofEpochMilli(now - agoMs).toString(),
            observedValue = observed,
            threshold = limit,
            place = place,
        )

    @Test
    fun `says an overspeed with the speed and the limit, rounded`() {
        val phrase = voice.phraseFor(warning("OVERSPEED", observed = 91.6, limit = 80.0))
        assertEquals(DriverWarningVoice.Phrase(R.string.warning_overspeed_figures, listOf(92, 80)), phrase)
    }

    @Test
    fun `falls back to plain words when the figures are missing`() {
        assertEquals(R.string.warning_overspeed, voice.phraseFor(warning("OVERSPEED"))?.id)
        assertEquals(R.string.warning_geofence_left, voice.phraseFor(warning("GEOFENCE_LEFT", place = " "))?.id)
    }

    @Test
    fun `names the geofence when it has a name`() {
        val phrase = voice.phraseFor(warning("GEOFENCE_ENTERED", place = "Depot gate 2"))
        assertEquals(DriverWarningVoice.Phrase(R.string.warning_geofence_entered_named, listOf("Depot gate 2")), phrase)
    }

    @Test
    fun `stays quiet about a reading that arrived late`() {
        assertNull(voice.phraseFor(warning("HARSH_BRAKING", agoMs = DriverWarningVoice.STALE_MS + 1)))
        // Staying quiet does not use up the turn: a fresh one is still said.
        assertNotNull(voice.phraseFor(warning("HARSH_BRAKING")))
    }

    @Test
    fun `says the same kind once a minute, and other kinds meanwhile`() {
        assertNotNull(voice.phraseFor(warning("HARSH_BRAKING")))
        now += 30_000
        assertNull(voice.phraseFor(warning("HARSH_BRAKING")))
        assertNotNull(voice.phraseFor(warning("OVERSPEED")))
        now += 31_000
        assertNotNull(voice.phraseFor(warning("HARSH_BRAKING")))
    }

    @Test
    fun `says nothing for a kind it does not know`() {
        assertNull(voice.phraseFor(warning("SOMETHING_NEW")))
        assertNull(voice.phraseFor(warning("OVERSPEED").copy(occurredAt = "not a time")))
    }

    @Test
    fun `reads the server's message and ignores every other event`() {
        val payload = Json.parseToJsonElement(
            """{"kind":"NOT_CHARGING","vehicleId":"v1","occurredAt":"2026-12-07T09:59:58Z","observedValue":12.4,"threshold":13.2,"unit":"V","place":null}""",
        )
        assertEquals("NOT_CHARGING", DriverWarning.from(SocketMessage(type = "driver.warning", payload = payload))?.kind)
        assertNull(DriverWarning.from(SocketMessage(type = "device.config.updated", payload = payload)))
        assertNull(DriverWarning.from(SocketMessage(type = "driver.warning", payload = null)))
    }
}
