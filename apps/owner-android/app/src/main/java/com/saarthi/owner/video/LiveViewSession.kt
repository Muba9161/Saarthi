package com.saarthi.owner.video

import android.os.SystemClock
import com.saarthi.owner.network.CamerasApi
import com.saarthi.owner.network.OwnerApi
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import org.webrtc.DataChannel
import org.webrtc.IceCandidate
import org.webrtc.MediaConstraints
import org.webrtc.MediaStream
import org.webrtc.MediaStreamTrack
import org.webrtc.PeerConnection
import org.webrtc.RtpTransceiver
import org.webrtc.SdpObserver
import org.webrtc.SessionDescription
import org.webrtc.VideoSink
import org.webrtc.VideoTrack

/** Why a live view is not playing, for the screen to put into words. */
enum class LiveFailure {
    /** Saarthi would not open the view, and said why (the detail). */
    NOT_OPENED,

    /** The server has no video gateway, so the ticket points nowhere. */
    NO_GATEWAY,

    /** The gateway is plain HTTP, which Android refuses outside the dev machine. */
    INSECURE_GATEWAY,

    /** Nothing answered at the gateway's address. */
    UNREACHABLE,

    /** The gateway, asking Saarthi, refused the ticket. */
    REFUSED,

    /** No device is sending video from this camera right now. */
    NOT_STREAMING,

    /** A driver's phone was asked to start the camera and did not, in time. */
    PHONE_NOT_STARTED,

    /** Negotiated, but the video never arrived, or it stopped. */
    LOST,

    FAILED,
}

/**
 * One viewing of one camera, from ticket to teardown.
 *
 *     Saarthi ─ticket─▶ this ─WHEP offer─▶ gateway ─video─▶ renderer
 *
 * It also keeps the camera's access log honest, which is the condition on
 * which watching a camera pointed at a driver is allowed at all: a keepalive
 * while the video plays, and an end the moment the viewer leaves, so the log
 * records how long somebody really watched.
 *
 * Single use. Trying again is a new session, and so a new line in the log.
 */
class LiveViewSession(
    private val video: LiveVideo,
    private val cameras: CamerasApi,
    private val cameraId: String,
) {

    sealed interface State {
        data object Connecting : State

        /** A driver's phone has been asked to start the camera; waiting for its stream. */
        data object Starting : State
        data object Playing : State
        data class Failed(val reason: LiveFailure, val detail: String? = null) : State
    }

    private val _state = MutableStateFlow<State>(State.Connecting)
    val state: StateFlow<State> = _state.asStateFlow()

    @Volatile private var closed = false
    private var ticket: CamerasApi.LiveTicket? = null
    private var connection: PeerConnection? = null
    private var remoteTrack: VideoTrack? = null
    private var sink: VideoSink? = null
    private var resourceUrl: String? = null

    /** Started and stopped from WebRTC's own thread as well as the screen's. */
    @Volatile private var keepAlive: Job? = null

    private val gathered = CompletableDeferred<Unit>()

    /**
     * Completes when the media connection settles, either way. An accepted offer
     * says nothing about whether video will flow: a gateway that advertises only
     * a LAN address answers perfectly and then never connects.
     */
    private val established = CompletableDeferred<Boolean>()

    /** Open the view and draw it into [into]. Returns once the outcome is known; [state] carries it. */
    suspend fun play(into: VideoSink) {
        val opened = try {
            cameras.openLive(cameraId)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (refused: Exception) {
            // The server's own words when it refused; a reply it could not read has none.
            return fail(LiveFailure.NOT_OPENED, (refused as? OwnerApi.Failure)?.message?.ifBlank { null })
        }
        ticket = opened
        if (closed) return
        if (opened.simulated || opened.protocol == "mock") return fail(LiveFailure.NO_GATEWAY)
        if (opened.starting) _state.value = State.Starting

        val peer = video.factory.createPeerConnection(configFor(opened), observer)
            ?: return fail(LiveFailure.FAILED)
        connection = peer

        // Receive-only video. No audio: a cabin microphone is a separate decision
        // the device app does not make either, and a viewer should not start playing sound.
        val transceiver = peer.addTransceiver(
            MediaStreamTrack.MediaType.MEDIA_TYPE_VIDEO,
            RtpTransceiver.RtpTransceiverInit(RtpTransceiver.RtpTransceiverDirection.RECV_ONLY),
        )
        // Under Unified Plan the receiver's track exists from the start, so the
        // renderer is attached now and shows the first frame the moment it lands.
        (transceiver.receiver.track() as? VideoTrack)?.let { track ->
            track.addSink(into)
            remoteTrack = track
            sink = into
        }

        val offer = peer.awaitOffer() ?: return fail(LiveFailure.FAILED)
        if (!peer.awaitLocal(offer)) return fail(LiveFailure.FAILED)
        withTimeoutOrNull(ICE_GATHER_TIMEOUT_MS) { gathered.await() }
        if (closed) return

        val session = awaitStream(opened, peer.localDescription?.description ?: offer.description) ?: return
        resourceUrl = session.resourceUrl
        if (closed) return

        if (!peer.awaitRemote(SessionDescription(SessionDescription.Type.ANSWER, session.answerSdp))) {
            return fail(LiveFailure.FAILED)
        }
        val connected = withTimeoutOrNull(MEDIA_CONNECT_TIMEOUT_MS) { established.await() } ?: false
        if (!connected) fail(LiveFailure.LOST)
    }

    /**
     * Stop watching. Safe to call more than once and at any point of [play].
     *
     * The renderer is detached here, synchronously, because the screen releases
     * it straight after; everything with a network in it finishes in the
     * background, after the screen has gone.
     */
    fun close() {
        if (closed) return
        closed = true
        keepAlive?.cancel()
        sink?.let { remoteTrack?.removeSink(it) }

        val peer = connection
        val opened = ticket
        val resource = resourceUrl
        video.scope.launch {
            if (opened != null && resource != null) video.whep.stop(resource, opened.token)
            peer?.dispose()
            // Best-effort: a view whose end never arrives is closed by the server's sweep.
            if (opened != null) runCatching { cameras.end(opened.sessionId) }
        }
    }

    /**
     * Send the offer, and keep sending it while a starting phone has no stream yet.
     *
     * The gateway answers 404 until the phone's first frames arrive, which
     * takes a few seconds after it is asked. The same offer is good for every
     * attempt. Returns null when it gave up, with [state] saying why.
     */
    private suspend fun awaitStream(opened: CamerasApi.LiveTicket, offerSdp: String): WhepClient.Session? {
        val deadline = SystemClock.elapsedRealtime() + START_WAIT_MS
        while (true) {
            try {
                return video.whep.play(opened.gatewayUrl, opened.token, offerSdp)
            } catch (refused: WhepClient.Refusal) {
                val waiting = opened.starting && refused.reason == LiveFailure.NOT_STREAMING
                if (!waiting) {
                    fail(refused.reason)
                    return null
                }
                if (SystemClock.elapsedRealtime() >= deadline) {
                    fail(LiveFailure.PHONE_NOT_STARTED)
                    return null
                }
            }
            delay(START_RETRY_MS)
            if (closed) return null
        }
    }

    private fun fail(reason: LiveFailure, detail: String? = null) {
        if (closed) return
        keepAlive?.cancel()
        _state.value = State.Failed(reason, detail)
    }

    private fun startKeepAlive(sessionId: String) {
        // A connection that drops and recovers starts it again.
        if (keepAlive?.isActive == true || closed) return
        keepAlive = video.scope.launch {
            while (isActive) {
                delay(KEEPALIVE_INTERVAL_MS)
                // One missed ping is inside the server's grace period; the next one
                // covers it. A failure here must not end a view that is playing.
                runCatching { cameras.keepAlive(sessionId) }
            }
        }
    }

    private val observer = object : PeerConnection.Observer {
        override fun onIceGatheringChange(newState: PeerConnection.IceGatheringState?) {
            if (newState == PeerConnection.IceGatheringState.COMPLETE) gathered.complete(Unit)
        }

        override fun onConnectionChange(newState: PeerConnection.PeerConnectionState?) {
            when (newState) {
                PeerConnection.PeerConnectionState.CONNECTED -> {
                    established.complete(true)
                    if (closed) return
                    _state.value = State.Playing
                    ticket?.let { startKeepAlive(it.sessionId) }
                }
                PeerConnection.PeerConnectionState.FAILED,
                PeerConnection.PeerConnectionState.DISCONNECTED -> {
                    established.complete(false)
                    fail(LiveFailure.LOST)
                }
                else -> Unit
            }
        }

        override fun onIceCandidate(candidate: IceCandidate?) = Unit
        override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>?) = Unit
        override fun onSignalingChange(state: PeerConnection.SignalingState?) = Unit
        override fun onIceConnectionChange(state: PeerConnection.IceConnectionState?) = Unit
        override fun onIceConnectionReceivingChange(receiving: Boolean) = Unit
        override fun onAddStream(stream: MediaStream?) = Unit
        override fun onRemoveStream(stream: MediaStream?) = Unit
        override fun onDataChannel(channel: DataChannel?) = Unit
        override fun onRenegotiationNeeded() = Unit
    }

    private companion object {
        /** Comfortably inside the server's grace period, as the web player pings. */
        const val KEEPALIVE_INTERVAL_MS = 30_000L
        const val ICE_GATHER_TIMEOUT_MS = 5_000L

        /** Long enough for a slow mobile connection, short enough that a hopeless one is reported. */
        const val MEDIA_CONNECT_TIMEOUT_MS = 20_000L
        const val SDP_TIMEOUT_MS = 10_000L

        /**
         * How long to wait for a driver's phone to start streaming. Its command
         * arrives over the device socket in a second or two, and the stream
         * connects in a few more; a phone that is offline never will.
         */
        const val START_WAIT_MS = 45_000L
        const val START_RETRY_MS = 3_000L

        fun configFor(ticket: CamerasApi.LiveTicket) = PeerConnection.RTCConfiguration(
            ticket.iceServers.map { server ->
                PeerConnection.IceServer.builder(server.urls)
                    .setUsername(server.username.orEmpty())
                    .setPassword(server.credential.orEmpty())
                    .createIceServer()
            },
        ).apply {
            sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
            continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_ONCE
            bundlePolicy = PeerConnection.BundlePolicy.MAXBUNDLE
            rtcpMuxPolicy = PeerConnection.RtcpMuxPolicy.REQUIRE
        }

        // libwebrtc reports through callbacks; each is wrapped in a one-shot
        // deferred so the sequence reads in order and a lost callback is a
        // timeout rather than a hang.

        suspend fun PeerConnection.awaitOffer(): SessionDescription? {
            val result = CompletableDeferred<SessionDescription?>()
            createOffer(
                object : SdpObserver {
                    override fun onCreateSuccess(description: SessionDescription?) {
                        result.complete(description)
                    }

                    override fun onCreateFailure(error: String?) {
                        result.complete(null)
                    }

                    override fun onSetSuccess() = Unit
                    override fun onSetFailure(error: String?) = Unit
                },
                MediaConstraints(),
            )
            return withTimeoutOrNull(SDP_TIMEOUT_MS) { result.await() }
        }

        suspend fun PeerConnection.awaitLocal(description: SessionDescription): Boolean =
            awaitSet { observer -> setLocalDescription(observer, description) }

        suspend fun PeerConnection.awaitRemote(description: SessionDescription): Boolean =
            awaitSet { observer -> setRemoteDescription(observer, description) }

        private suspend fun awaitSet(set: (SdpObserver) -> Unit): Boolean {
            val done = CompletableDeferred<Boolean>()
            set(
                object : SdpObserver {
                    override fun onSetSuccess() {
                        done.complete(true)
                    }

                    override fun onSetFailure(error: String?) {
                        done.complete(false)
                    }

                    override fun onCreateSuccess(description: SessionDescription?) = Unit
                    override fun onCreateFailure(error: String?) = Unit
                },
            )
            return withTimeoutOrNull(SDP_TIMEOUT_MS) { done.await() } ?: false
        }
    }
}
