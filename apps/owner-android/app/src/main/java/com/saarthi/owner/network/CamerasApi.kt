package com.saarthi.owner.network

import com.saarthi.owner.R
import com.saarthi.owner.ui.common.Words
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer

/**
 * A vehicle's cameras and live views, as the web app's camera wall reads them.
 *
 * Saarthi never carries a frame. Opening a live view returns a short-lived
 * ticket for the video gateway, and the player talks to the gateway directly
 * (see `video/LiveViewer.kt`). What this API does hold is the record that
 * somebody watched: the session it opens is in the camera's access log, so a
 * view that stays open must say so ([keepAlive]) and one that closes must say
 * that too ([end]).
 */
class CamerasApi(private val api: OwnerApi) {

    @Serializable
    data class Camera(
        val id: String,
        val channel: Int = 1,
        /** FRONT, CABIN, LEFT, RIGHT, REAR, CARGO or OTHER. */
        val position: String = "OTHER",
        val label: String? = null,
        /** ONLINE while the device is publishing, OFFLINE once it stops. */
        val status: String = "UNKNOWN",
        val enabled: Boolean = true,
        val lastFrameAt: String? = null,
    ) {
        val live: Boolean get() = enabled && status == "ONLINE"

        /** The name the owner gave it, else where it points. */
        val title: String get() = label?.ifBlank { null } ?: positionWord(position)
    }

    @Serializable
    data class IceServer(val urls: String, val username: String? = null, val credential: String? = null)

    /** The ticket for one viewing session. The token is returned once and never stored on the phone. */
    @Serializable
    data class LiveTicket(
        val sessionId: String,
        /** The WHEP endpoint. A gateway address, never the device's own. */
        val gatewayUrl: String,
        val token: String,
        /** `webrtc` against a real gateway; `mock` where the server has none. */
        val protocol: String = "webrtc",
        val iceServers: List<IceServer> = emptyList(),
        /** True when nothing real is on the other end of the ticket. */
        val simulated: Boolean = false,
        /**
         * True when opening this view asked a driver's phone to start the
         * camera. The gateway has no stream for the first few seconds, so the
         * player waits for it instead of reporting "not streaming".
         */
        val starting: Boolean = false,
    )

    suspend fun forVehicle(vehicleId: String): List<Camera> =
        api.get("/fleet/vehicles/$vehicleId/cameras", ListSerializer(Camera.serializer())).orEmpty()

    /** Open a viewing session. The server records it before the ticket exists. */
    suspend fun openLive(cameraId: String): LiveTicket =
        api.post("/cameras/$cameraId/live", "{}", LiveTicket.serializer())
            ?: throw OwnerApi.Failure.Refused(200, Words.get(R.string.net_error_empty_reply))

    /** Still watching, so the session sweep does not close a view somebody has open. */
    suspend fun keepAlive(sessionId: String) {
        api.postNoReply("/cameras/sessions/$sessionId/keepalive")
    }

    /** Stopped watching, so the access log holds the real length of the view. */
    suspend fun end(sessionId: String) {
        api.postNoReply("/cameras/sessions/$sessionId/end")
    }

    companion object {
        /** The server's `TELEMETRY_READ`: listing a vehicle's cameras and watching one. */
        const val CAN_WATCH = "telemetry.read"

        /** The plan features the camera routes check: cameras fitted, and live telemetry. */
        const val FEATURE_HARDWARE = "hardware.connectivity"
        const val FEATURE_LIVE = "telemetry.live"

        /** The driver's phone camera, on any paid plan without a tracker. */
        const val FEATURE_PHONE_CAMERA = "camera.phone"

        fun positionWord(position: String): String = when (position) {
            "FRONT" -> Words.get(R.string.camera_position_front)
            "CABIN" -> Words.get(R.string.camera_position_cabin)
            "LEFT" -> Words.get(R.string.camera_position_left)
            "RIGHT" -> Words.get(R.string.camera_position_right)
            "REAR" -> Words.get(R.string.camera_position_rear)
            "CARGO" -> Words.get(R.string.camera_position_cargo)
            else -> Words.get(R.string.camera_position_other)
        }
    }
}
