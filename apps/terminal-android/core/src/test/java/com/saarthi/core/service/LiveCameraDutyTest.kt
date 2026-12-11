package com.saarthi.core.service

import com.saarthi.core.network.DeviceCommandDto
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LiveCameraDutyTest {

    private val json = Json { ignoreUnknownKeys = true }

    private fun command(id: String, type: String, channel: Int? = 1) =
        DeviceCommandDto(
            id = id,
            type = type,
            payload = channel?.let {
                json.parseToJsonElement("""{"cameraId":"cam","channel":$it}""") as JsonObject
            },
        )

    @Test
    fun `the last camera command wins and earlier ones are replaced`() {
        val start = command("a", DeviceCommandDto.START_CAMERA)
        val stop = command("b", DeviceCommandDto.STOP_CAMERA)

        val batch = LiveCameraDuty.Batch.of(listOf(start, stop))

        assertEquals(stop, batch.final)
        assertEquals(listOf(start), batch.replaced)
        assertEquals(emptyList<DeviceCommandDto>(), batch.unsupported)
    }

    @Test
    fun `commands Humsafar does not carry out are answered, not run`() {
        val ping = command("p", "PING", channel = null)
        val start = command("s", DeviceCommandDto.START_CAMERA, channel = 2)

        val batch = LiveCameraDuty.Batch.of(listOf(ping, start))

        assertEquals(start, batch.final)
        assertEquals(listOf(ping), batch.unsupported)
        assertEquals(emptyList<DeviceCommandDto>(), batch.replaced)
    }

    @Test
    fun `an empty batch does nothing`() {
        val batch = LiveCameraDuty.Batch.of(emptyList())

        assertNull(batch.final)
        assertEquals(emptyList<DeviceCommandDto>(), batch.replaced)
    }

    @Test
    fun `the channel is read from the command as Saarthi sends it`() {
        val raw = """[
            {"id":"c1","type":"START_CAMERA","payload":{"cameraId":"cam","channel":2},
             "issuedAt":"2026-12-10T00:00:00.000Z","expiresAt":"2026-12-10T00:01:00.000Z"},
            {"id":"c2","type":"PING","payload":null}
        ]"""

        val commands = json.decodeFromString(ListSerializer(DeviceCommandDto.serializer()), raw)

        assertEquals(2, commands[0].channel)
        assertNull(commands[1].channel)
    }
}
