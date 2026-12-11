package com.saarthi.core.service

import com.saarthi.core.SaarthiApp
import com.saarthi.core.network.CommandAckRequest
import com.saarthi.core.network.DeviceCommandDto
import com.saarthi.core.network.RealtimeClient
import com.saarthi.core.network.acknowledgeCommand
import com.saarthi.core.network.collectCommands
import com.saarthi.core.util.DebugLog
import com.saarthi.core.video.LiveCamera
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * Carrying out Saarthi's camera commands on a driver's phone.
 *
 * The owner opens a camera in Saarthi; Saarthi records a START_CAMERA for this
 * phone and pushes a nudge down the device socket. This collects the command,
 * starts the stream, and reports back. STOP_CAMERA arrives when the last viewer
 * closes the camera, and the end of the shift stops it regardless.
 *
 * The socket only says "a command is waiting"; the command itself is always
 * collected over HTTP, where Saarthi marks it delivered. One path for both the
 * push and the poll means a command cannot be carried out twice.
 */
internal class LiveCameraDuty(
    private val app: SaarthiApp,
    private val camera: LiveCamera,
    private val onShift: StateFlow<Boolean>,
    /** Why the camera cannot open right now, or null when it can. */
    private val cameraBlocker: () -> String?,
) {

    /**
     * Requests to collect. Conflated: a nudge that arrives mid-collection queues
     * exactly one more pass, so a command created a moment after the last
     * fetch is not left waiting for the next trigger.
     */
    private val wanted = Channel<Unit>(Channel.CONFLATED)

    /** Every loop this needs, each suspended for the life of the service. */
    fun launchIn(scope: CoroutineScope): List<Job> = listOf(
        scope.launch { for (nudge in wanted) collect(scope) },
        scope.launch {
            app.realtime.messages.filter { it.type == DEVICE_COMMAND_EVENT }.collect { wanted.trySend(Unit) }
        },
        // Anything pushed while the socket was down.
        scope.launch {
            app.realtime.status.filter { it == RealtimeClient.Status.CONNECTED }.collect { wanted.trySend(Unit) }
        },
        // The fallback, on shift and only without a socket: a mobile network
        // drops it often, and the owner is waiting on the other end.
        scope.launch {
            while (isActive) {
                delay(POLL_INTERVAL_MS)
                if (onShift.value && app.realtime.status.value != RealtimeClient.Status.CONNECTED) {
                    wanted.trySend(Unit)
                }
            }
        },
        scope.launch { onShift.filter { !it }.collect { camera.stop() } },
    )

    private suspend fun collect(scope: CoroutineScope) {
        val commands = try {
            app.repository.api.collectCommands()
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            DebugLog.debug(TAG, "Commands not collected: ${error.message}")
            return
        }
        if (commands.isEmpty()) return

        val batch = Batch.of(commands)
        batch.replaced.forEach { acknowledge(it, "Replaced by a later camera command.") }
        batch.unsupported.forEach { acknowledge(it, "Humsafar does not carry out ${it.type}.") }

        // Its own coroutine: a start takes seconds to connect, and a stop that
        // arrives meanwhile must not queue behind it.
        batch.final?.let { final -> scope.launch { acknowledge(final, carryOut(final)) } }
    }

    /**
     * What to do with one collection, oldest first as Saarthi hands it over.
     *
     * Only the last camera instruction decides what the camera does: a start
     * followed by a stop in the same batch means "off", and the start is
     * answered as replaced rather than run for a moment.
     */
    internal data class Batch(
        val final: DeviceCommandDto?,
        val replaced: List<DeviceCommandDto>,
        val unsupported: List<DeviceCommandDto>,
    ) {
        companion object {
            fun of(commands: List<DeviceCommandDto>): Batch {
                val camera = commands.filter { it.type in CAMERA_COMMANDS }
                return Batch(
                    final = camera.lastOrNull(),
                    replaced = camera.dropLast(1),
                    unsupported = commands.filter { it.type !in CAMERA_COMMANDS },
                )
            }
        }
    }

    /** Returns null on success, or why not. */
    private suspend fun carryOut(command: DeviceCommandDto): String? {
        if (command.type == DeviceCommandDto.STOP_CAMERA) {
            camera.stop()
            return null
        }
        val channel = command.channel ?: return "The command named no camera channel."
        cameraBlocker()?.let { return it }
        return camera.start(channel)
    }

    private suspend fun acknowledge(command: DeviceCommandDto, error: String?) {
        try {
            app.repository.api.acknowledgeCommand(
                command.id,
                CommandAckRequest(success = error == null, error = error),
            )
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (failure: Exception) {
            DebugLog.warn(TAG, "Could not acknowledge ${command.type}: ${failure.message}")
        }
        if (error != null) DebugLog.info(TAG, "${command.type} not carried out: $error")
    }

    private companion object {
        const val TAG = "LiveCamera"

        /** `RealtimeEvent.DEVICE_COMMAND` in `packages/shared`. */
        const val DEVICE_COMMAND_EVENT = "device.command"

        val CAMERA_COMMANDS = setOf(DeviceCommandDto.START_CAMERA, DeviceCommandDto.STOP_CAMERA)

        /** Matches the reporting service's own state poll. */
        const val POLL_INTERVAL_MS = 30_000L
    }
}
