package com.saarthi.owner.video

import android.content.Context
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.webrtc.DefaultVideoDecoderFactory
import org.webrtc.DefaultVideoEncoderFactory
import org.webrtc.EglBase
import org.webrtc.PeerConnectionFactory

/**
 * WebRTC for the whole process, created the first time a camera is opened.
 *
 * `PeerConnectionFactory.initialize` loads the native library and may run only
 * once, and one EGL context is shared by the hardware decoder and every
 * renderer. So this is a singleton rather than something a screen creates;
 * an owner who never opens a camera never pays for it.
 */
class LiveVideo private constructor(context: Context) {

    val eglBase: EglBase = EglBase.create()

    internal val factory: PeerConnectionFactory

    internal val whep = WhepClient()

    /**
     * For work that must finish after the screen that started it has gone:
     * closing the gateway session and telling Saarthi the view ended. A
     * screen's own scope is cancelled at exactly that moment.
     */
    internal val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    init {
        PeerConnectionFactory.initialize(
            PeerConnectionFactory.InitializationOptions.builder(context.applicationContext)
                // Native tracing off: noisy, and one more place a ticket could be logged.
                .setEnableInternalTracer(false)
                .createInitializationOptions(),
        )
        factory = PeerConnectionFactory.builder()
            // Hardware decoding where the phone has it. The encoder factory is set
            // too, as the device app sets it, so the offer lists the same codecs.
            .setVideoDecoderFactory(DefaultVideoDecoderFactory(eglBase.eglBaseContext))
            .setVideoEncoderFactory(DefaultVideoEncoderFactory(eglBase.eglBaseContext, true, true))
            .createPeerConnectionFactory()
    }

    companion object {
        @Volatile private var instance: LiveVideo? = null

        fun get(context: Context): LiveVideo =
            instance ?: synchronized(this) {
                instance ?: LiveVideo(context).also { instance = it }
            }
    }
}
