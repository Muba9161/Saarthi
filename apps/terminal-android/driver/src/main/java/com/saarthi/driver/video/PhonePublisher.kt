package com.saarthi.driver.video

import android.content.Context
import com.saarthi.core.network.PublishTicketDto
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.webrtc.Camera2Enumerator
import org.webrtc.CameraVideoCapturer
import org.webrtc.DataChannel
import org.webrtc.DefaultVideoDecoderFactory
import org.webrtc.DefaultVideoEncoderFactory
import org.webrtc.EglBase
import org.webrtc.IceCandidate
import org.webrtc.MediaConstraints
import org.webrtc.MediaStream
import org.webrtc.PeerConnection
import org.webrtc.PeerConnectionFactory
import org.webrtc.RtpTransceiver
import org.webrtc.SdpObserver
import org.webrtc.SessionDescription
import org.webrtc.SurfaceTextureHelper
import org.webrtc.VideoSource
import org.webrtc.VideoTrack
import java.util.concurrent.atomic.AtomicBoolean

/**
 * The phone's camera as a WebRTC stream.
 *
 *     Camera2 -> VideoSource -> VideoTrack -> PeerConnection -> WHIP -> gateway
 *
 * Mechanics only: when to stream, for how long and what to do when it drops are
 * [DriverLiveCamera]'s. Video only. A microphone in the cab streaming without
 * its own explicit decision would be a much bigger step than a picture.
 *
 * One per process. `PeerConnectionFactory.initialize` loads a native library
 * and may run once, so this belongs to the application, created on the first
 * stream rather than at start-up: a driver nobody watches never loads it.
 */
internal class PhonePublisher(context: Context) {

    private val appContext = context.applicationContext
    private val whip = WhipClient()

    private val eglBase: EglBase by lazy { EglBase.create() }

    private val factory: PeerConnectionFactory by lazy {
        PeerConnectionFactory.initialize(
            PeerConnectionFactory.InitializationOptions.builder(appContext)
                // Off: noisy, and one more place a credential could be logged.
                .setEnableInternalTracer(false)
                .createInitializationOptions(),
        )
        PeerConnectionFactory.builder()
            // Hardware H.264 where the phone has it; VP8 in software otherwise.
            .setVideoEncoderFactory(DefaultVideoEncoderFactory(eglBase.eglBaseContext, true, true))
            .setVideoDecoderFactory(DefaultVideoDecoderFactory(eglBase.eglBaseContext))
            .createPeerConnectionFactory()
    }

    data class Format(val width: Int, val height: Int, val fps: Int)

    private var capturer: CameraVideoCapturer? = null
    private var surfaceHelper: SurfaceTextureHelper? = null
    private var source: VideoSource? = null
    private var track: VideoTrack? = null
    private var format: Format? = null

    /** A screen on this phone holds the lens; capture waits for it. */
    private var paused = false

    /** Whether `startCapture` is in effect on [capturer]. */
    private var capturing = false

    // -----------------------------------------------------------------------
    // The camera
    // -----------------------------------------------------------------------

    /**
     * Open the lens for [channel] (1 faces the road, 2 the cabin).
     *
     * No fallback to the other lens. An owner who asked for the road and got
     * the driver's face instead would be watching something nobody agreed to.
     */
    @Synchronized
    fun openCamera(channel: Int, format: Format) {
        closeCamera()
        val enumerator = Camera2Enumerator(appContext)
        val wantCabin = channel == CABIN_CHANNEL
        val name = enumerator.deviceNames.firstOrNull {
            if (wantCabin) enumerator.isFrontFacing(it) else enumerator.isBackFacing(it)
        } ?: throw WhipClient.Refusal(
            0,
            if (wantCabin) "This phone has no cabin-facing camera." else "This phone has no road-facing camera.",
            retry = false,
        )
        val created = enumerator.createCapturer(name, null)
            ?: throw WhipClient.Refusal(0, "The phone's camera could not be opened.")

        val helper = SurfaceTextureHelper.create("HumsafarCapture", eglBase.eglBaseContext)
        val videoSource = factory.createVideoSource(false)
        created.initialize(helper, appContext, videoSource.capturerObserver)

        capturer = created
        surfaceHelper = helper
        source = videoSource
        track = factory.createVideoTrack("humsafar-video", videoSource).apply { setEnabled(true) }
        this.format = format
        if (!paused) {
            created.startCapture(format.width, format.height, format.fps)
            capturing = true
        }
    }

    @Synchronized
    fun closeCamera() {
        if (capturing) runCatching { capturer?.stopCapture() }
        capturing = false
        track?.dispose()
        source?.dispose()
        surfaceHelper?.dispose()
        runCatching { capturer?.dispose() }
        track = null
        source = null
        surfaceHelper = null
        capturer = null
        format = null
    }

    /**
     * Give the lens up to a screen on this phone, or take it back.
     *
     * The connection stays up meanwhile, so the viewer sees the picture freeze
     * and carry on rather than the stream ending.
     */
    @Synchronized
    fun setPaused(value: Boolean) {
        paused = value
        val camera = capturer ?: return
        val wanted = format ?: return
        if (value && capturing) {
            runCatching { camera.stopCapture() }
            capturing = false
        } else if (!value && !capturing) {
            runCatching { camera.startCapture(wanted.width, wanted.height, wanted.fps) }
            capturing = true
        }
    }

    // -----------------------------------------------------------------------
    // The stream
    // -----------------------------------------------------------------------

    /** One published stream. [lost] completes when its connection breaks. */
    inner class Stream internal constructor(
        private val connection: PeerConnection,
        val lost: CompletableDeferred<Unit>,
    ) {
        private var session: WhipClient.Session? = null
        private var token: String? = null
        private val released = AtomicBoolean(false)

        internal fun opened(session: WhipClient.Session, token: String) {
            this.session = session
            this.token = token
        }

        /** Tell the gateway, then release the connection. Safe to call twice. */
        suspend fun close() {
            if (!released.compareAndSet(false, true)) return
            val open = session
            val credential = token
            if (open != null && credential != null) whip.delete(open.resourceUrl, credential)
            runCatching { connection.close() }
            runCatching { connection.dispose() }
        }
    }

    /**
     * Publish the open camera to the gateway in [ticket].
     *
     * Returns once media is actually flowing, not merely once the gateway
     * answered: on mobile data against a gateway that advertises only a LAN
     * address the handshake succeeds and the connection never does, and calling
     * that "live" would make the phone and the owner's screen disagree.
     */
    suspend fun publish(ticket: PublishTicketDto): Stream {
        val videoTrack = synchronized(this) { track }
            ?: throw WhipClient.Refusal(0, "The phone's camera is not open.")

        val iceServers = ticket.iceServers.map { server ->
            PeerConnection.IceServer.builder(server.urls)
                .setUsername(server.username.orEmpty())
                .setPassword(server.credential.orEmpty())
                .createIceServer()
        }
        val config = PeerConnection.RTCConfiguration(iceServers).apply {
            sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
            continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_ONCE
            bundlePolicy = PeerConnection.BundlePolicy.MAXBUNDLE
            rtcpMuxPolicy = PeerConnection.RtcpMuxPolicy.REQUIRE
        }

        val gathered = CompletableDeferred<Unit>()
        val established = CompletableDeferred<Boolean>()
        val lost = CompletableDeferred<Unit>()

        val connection = factory.createPeerConnection(
            config,
            object : PeerConnection.Observer {
                override fun onIceGatheringChange(state: PeerConnection.IceGatheringState?) {
                    if (state == PeerConnection.IceGatheringState.COMPLETE) gathered.complete(Unit)
                }

                override fun onConnectionChange(state: PeerConnection.PeerConnectionState?) {
                    when (state) {
                        PeerConnection.PeerConnectionState.CONNECTED -> established.complete(true)
                        PeerConnection.PeerConnectionState.FAILED,
                        PeerConnection.PeerConnectionState.DISCONNECTED,
                        PeerConnection.PeerConnectionState.CLOSED,
                        -> {
                            established.complete(false)
                            lost.complete(Unit)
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
            },
        ) ?: throw WhipClient.Refusal(0, "WebRTC could not be started on this phone.")

        val stream = Stream(connection, lost)
        try {
            connection.addTransceiver(
                videoTrack,
                RtpTransceiver.RtpTransceiverInit(RtpTransceiver.RtpTransceiverDirection.SEND_ONLY),
            )
            val offer = connection.awaitOffer()
                ?: throw WhipClient.Refusal(0, "The phone could not prepare the stream.")
            if (!connection.awaitLocal(offer)) {
                throw WhipClient.Refusal(0, "The phone could not prepare the stream.")
            }
            // Non-trickle: the offer leaves with every candidate in it, which
            // works against every WHIP server, not only those with PATCH.
            withTimeoutOrNull(ICE_GATHER_TIMEOUT_MS) { gathered.await() }
            val completeOffer = connection.localDescription?.description ?: offer.description

            val session = whip.publish(ticket.ingestUrl, ticket.token, completeOffer)
            stream.opened(session, ticket.token)
            if (!connection.awaitRemote(SessionDescription(SessionDescription.Type.ANSWER, session.answerSdp))) {
                throw WhipClient.Refusal(0, "The video gateway's answer was not usable.")
            }
            // Saarthi's ceiling on the driver's uplink, applied once the sender exists.
            val maxBps = ticket.constraints.maxBitrateKbps * 1_000
            connection.setBitrate(MIN_BITRATE_BPS, maxBps / 2, maxBps)

            val connected = withTimeoutOrNull(MEDIA_CONNECT_TIMEOUT_MS) { established.await() } ?: false
            if (!connected) {
                throw WhipClient.Refusal(
                    0,
                    "The gateway accepted the stream but no media connection could be made. " +
                        "On mobile data this usually means the gateway needs a TURN relay.",
                )
            }
            return stream
        } catch (failure: Throwable) {
            withContext(NonCancellable) { stream.close() }
            throw failure
        }
    }

    private companion object {
        const val CABIN_CHANNEL = 2
        const val ICE_GATHER_TIMEOUT_MS = 8_000L

        /** Longer than the gateway's own patience, so a slow link is not abandoned first. */
        const val MEDIA_CONNECT_TIMEOUT_MS = 20_000L
        const val SDP_TIMEOUT_MS = 10_000L

        /** Below this a 720p picture stops being one a hazard can be read from. */
        const val MIN_BITRATE_BPS = 150_000

        /*
         * libwebrtc reports each step through a callback, and createOffer and
         * setLocalDescription share one observer interface. One-shot deferreds
         * read in order and turn a missed callback into a timeout, not a hang.
         */

        suspend fun PeerConnection.awaitOffer(): SessionDescription? {
            val result = CompletableDeferred<SessionDescription?>()
            val constraints = MediaConstraints().apply {
                mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", "false"))
                mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "false"))
            }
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
                constraints,
            )
            return withTimeoutOrNull(SDP_TIMEOUT_MS) { result.await() }
        }

        suspend fun PeerConnection.awaitLocal(description: SessionDescription): Boolean =
            awaitSet { observer -> setLocalDescription(observer, description) }

        suspend fun PeerConnection.awaitRemote(description: SessionDescription): Boolean =
            awaitSet { observer -> setRemoteDescription(observer, description) }

        suspend fun awaitSet(apply: (SdpObserver) -> Unit): Boolean {
            val done = CompletableDeferred<Boolean>()
            apply(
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
