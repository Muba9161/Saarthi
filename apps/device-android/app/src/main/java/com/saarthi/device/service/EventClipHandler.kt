package com.saarthi.device.service

import com.saarthi.device.network.ApiException
import com.saarthi.device.network.CaptureEventClipPayload
import com.saarthi.device.network.CommandAck
import com.saarthi.device.network.DeviceApi
import com.saarthi.device.network.DeviceCommandDto
import com.saarthi.device.util.DebugLog
import com.saarthi.device.video.ClipCutter
import com.saarthi.device.video.RoadRecorder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import java.io.File
import java.time.Instant

/**
 * Answer a CAPTURE_EVENT_CLIP command: cut the seconds around a harsh brake out
 * of the road camera's rolling recording and send them to Saarthi.
 *
 * Every request gets an answer. A clip that cannot be made is reported with the
 * reason, so the safety inbox says "the camera was in use for live view" rather
 * than leaving a clip on its way forever.
 */
class EventClipHandler(
    private val api: DeviceApi,
    private val recorder: RoadRecorder,
    private val workDirectory: File,
    /** Whether live view has the lens right now. */
    private val liveViewActive: () -> Boolean,
) {
    private val json = Json { ignoreUnknownKeys = true }

    suspend fun handle(command: DeviceCommandDto): CommandAck {
        val request = command.payload
            ?.let { runCatching { json.decodeFromJsonElement(CaptureEventClipPayload.serializer(), it) }.getOrNull() }
            ?: return CommandAck(success = false, error = "The clip request could not be read.")

        val occurredAt = runCatching { Instant.parse(request.occurredAt).toEpochMilli() }.getOrNull()
            ?: return CommandAck(success = false, error = "The clip request had no readable time.")
        val from = occurredAt - request.beforeSeconds * 1_000L
        val to = occurredAt + request.afterSeconds * 1_000L

        if (request.channel != ROAD_CHANNEL) {
            return unavailable(request.clipId, "This phone keeps video from the road camera only.")
        }

        // The window's end may still be in the future, or in the file being written.
        waitForFootage(to)

        val segments = recorder.acquire(from, to)
            ?: return unavailable(request.clipId, whyNoFootage())

        val output = File(workDirectory, "clip-${request.clipId}.mp4")
        val durationMs = try {
            withContext(Dispatchers.IO) { ClipCutter.cut(segments, from, to, output) }
        } finally {
            // Copied out; the recording may roll on over these files now.
            recorder.release()
        }
        return try {
            if (durationMs == null) {
                unavailable(request.clipId, "The footage for that moment could not be read.")
            } else {
                upload(request.clipId, output, durationMs)
            }
        } finally {
            output.delete()
        }
    }

    /** Up to the moment the window closes plus the file it lands in being finished, and no longer. */
    private suspend fun waitForFootage(to: Long) {
        val deadline = System.currentTimeMillis() + MAX_WAIT_MS + (to - System.currentTimeMillis()).coerceAtLeast(0)
        while (System.currentTimeMillis() < deadline) {
            if (!recorder.isRecording || recorder.hasFinishedThrough(to)) return
            delay(POLL_MS)
        }
    }

    private fun whyNoFootage(): String = when {
        liveViewActive() -> "The camera was in use for live view."
        !recorder.isRecording -> "The road camera was not recording."
        else -> "The footage for that moment was no longer on the phone."
    }

    /** A few tries over a couple of minutes: the request stays open for longer than that. */
    private suspend fun upload(clipId: String, file: File, durationMs: Long): CommandAck {
        var lastError: String? = null
        repeat(UPLOAD_ATTEMPTS) { attempt ->
            try {
                val stored = api.uploadEventClip(clipId, file, durationMs)
                DebugLog.add("SAFETY CLIP SENT ($clipId, ${file.length() / 1024} KB)")
                return CommandAck(
                    success = true,
                    result = buildJsonObject {
                        put("clipId", JsonPrimitive(stored.id))
                        put("sizeBytes", JsonPrimitive(file.length()))
                    },
                )
            } catch (error: ApiException) {
                lastError = error.message
                // Refused, rather than unreachable: retrying will not change the answer.
                if (error.status != 0) return CommandAck(success = false, error = error.message)
                delay(RETRY_BASE_MS shl attempt)
            }
        }
        return CommandAck(success = false, error = lastError ?: "The clip could not be sent.")
    }

    private suspend fun unavailable(clipId: String, reason: String): CommandAck {
        DebugLog.add("SAFETY CLIP UNAVAILABLE: $reason")
        runCatching { api.reportEventClipUnavailable(clipId, reason) }
            .onFailure { DebugLog.add("SAFETY CLIP: could not report unavailable (${it.message})") }
        return CommandAck(success = false, error = reason)
    }

    companion object {
        const val TYPE = "CAPTURE_EVENT_CLIP"

        /** Channel 1 is the road-facing lens, as the server registers a phone's cameras. */
        private const val ROAD_CHANNEL = 1

        private const val MAX_WAIT_MS = 30_000L
        private const val POLL_MS = 1_000L
        private const val UPLOAD_ATTEMPTS = 3
        private const val RETRY_BASE_MS = 15_000L
    }
}
