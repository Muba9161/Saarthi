package com.saarthi.core.network

import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive

/*
 * The device-gateway endpoints behind a live camera: the commands Saarthi sends
 * this device, and the publish ticket, keep-alive and close for a stream.
 *
 * Video itself never passes through Saarthi. The ticket names a gateway and the
 * frames go there; these calls are the record that the camera was on.
 */

private const val GATEWAY = "/api/v1/device-gateway"

/** One instruction from Saarthi, as `GET /commands` hands it over. */
@Serializable
data class DeviceCommandDto(
    val id: String,
    val type: String,
    val payload: JsonObject? = null,
) {
    /** The camera channel a START_CAMERA or STOP_CAMERA names, if it names one. */
    val channel: Int?
        get() = payload?.get("channel")?.jsonPrimitive?.intOrNull

    companion object {
        const val START_CAMERA = "START_CAMERA"
        const val STOP_CAMERA = "STOP_CAMERA"
    }
}

@Serializable
data class CommandAckRequest(
    val success: Boolean,
    val error: String? = null,
)

@Serializable
data class PublishTicketRequest(val channel: Int)

@Serializable
data class PublishIceServerDto(
    val urls: String,
    val username: String? = null,
    val credential: String? = null,
)

/** Saarthi's ceiling on what this stream may cost the driver's data plan. */
@Serializable
data class PublishConstraintsDto(
    val maxWidth: Int = 1280,
    val maxHeight: Int = 720,
    val maxFrameRate: Int = 15,
    val maxBitrateKbps: Int = 1500,
)

@Serializable
data class PublishTicketDto(
    val sessionId: String,
    val ingestUrl: String,
    val token: String,
    val iceServers: List<PublishIceServerDto> = emptyList(),
    val constraints: PublishConstraintsDto = PublishConstraintsDto(),
    /** A placeholder ticket from a server with no video gateway: nowhere to send frames. */
    val simulated: Boolean = false,
)

@Serializable
data class PublishKeepAliveDto(
    /** People watching this camera right now. Absent from an older server. */
    val viewers: Int? = null,
)

/** Collect waiting commands. Saarthi marks them delivered as it hands them over. */
suspend fun SaarthiApi.collectCommands(): List<DeviceCommandDto> =
    get("$GATEWAY/commands", ListSerializer(DeviceCommandDto.serializer()))

/** Report what this device did with a command. */
suspend fun SaarthiApi.acknowledgeCommand(id: String, ack: CommandAckRequest) {
    post(
        "$GATEWAY/commands/$id/ack",
        ack,
        CommandAckRequest.serializer(),
        JsonElement.serializer(),
    )
}

/** A credential to publish one camera, with the gateway it is good for. */
suspend fun SaarthiApi.publishTicket(channel: Int): PublishTicketDto = post(
    "$GATEWAY/camera/publish-ticket",
    PublishTicketRequest(channel),
    PublishTicketRequest.serializer(),
    PublishTicketDto.serializer(),
)

/** Still publishing. Answers with how many people are watching. */
suspend fun SaarthiApi.keepPublishing(sessionId: String): PublishKeepAliveDto = post(
    "$GATEWAY/camera/sessions/$sessionId/keepalive",
    JsonObject(emptyMap()),
    JsonObject.serializer(),
    PublishKeepAliveDto.serializer(),
)

/** Close a publishing session, so the access log has a real end time. */
suspend fun SaarthiApi.endPublishing(sessionId: String) {
    post(
        "$GATEWAY/camera/sessions/$sessionId/end",
        JsonObject(emptyMap()),
        JsonObject.serializer(),
        JsonElement.serializer(),
    )
}
