package com.saarthi.owner.ui.cameras

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.toRect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.saarthi.owner.OwnerApp
import com.saarthi.owner.R
import com.saarthi.owner.network.CamerasApi
import com.saarthi.owner.ui.common.DetailScreen
import com.saarthi.owner.ui.common.formatPlate
import com.saarthi.owner.ui.design.Brand
import com.saarthi.owner.ui.design.ButtonTone
import com.saarthi.owner.ui.design.LineIcon
import com.saarthi.owner.ui.design.Lucide
import com.saarthi.owner.ui.design.NoticeCard
import com.saarthi.owner.ui.design.NoticeTone
import com.saarthi.owner.ui.design.RingSpinner
import com.saarthi.owner.ui.design.SType
import com.saarthi.owner.ui.design.Saarthi
import com.saarthi.owner.ui.design.SaarthiButton
import com.saarthi.owner.ui.design.StatusPill
import com.saarthi.owner.ui.design.rise
import com.saarthi.owner.ui.design.stagger
import com.saarthi.owner.video.LiveFailure
import com.saarthi.owner.video.LiveVideo
import com.saarthi.owner.video.LiveViewSession
import com.saarthi.owner.video.LiveViewer
import org.webrtc.RendererCommon
import org.webrtc.SurfaceViewRenderer

/** The stage's shape until the first frame says otherwise. */
private const val DEFAULT_ASPECT = 16f / 9f

/** Taller than this and a portrait phone camera would push everything else off the screen. */
private const val TALLEST_ASPECT = 3f / 4f
private const val WIDEST_ASPECT = 21f / 9f
private val StageRadius = 22.dp

/**
 * One camera, live.
 *
 * The video goes gateway → phone and never through Saarthi; Saarthi only
 * issued the ticket and records that this person is watching, which the
 * notice under the picture says plainly.
 */
@Composable
fun CameraLiveScreen(app: OwnerApp, registrationNumber: String, camera: CamerasApi.Camera) {
    val context = LocalContext.current
    val video = remember { LiveVideo.get(context) }
    var aspect by remember { mutableFloatStateOf(DEFAULT_ASPECT) }

    val renderer = remember {
        SurfaceViewRenderer(context).apply {
            init(
                video.eglBase.eglBaseContext,
                object : RendererCommon.RendererEvents {
                    override fun onFirstFrameRendered() = Unit

                    // On the render thread; snapshot state may be written from any thread.
                    override fun onFrameResolutionChanged(width: Int, height: Int, rotation: Int) {
                        val (w, h) = if (rotation % 180 == 0) width to height else height to width
                        if (w > 0 && h > 0) aspect = w.toFloat() / h
                    }
                },
            )
            setScalingType(RendererCommon.ScalingType.SCALE_ASPECT_FIT)
            setEnableHardwareScaler(true)
            // Somebody watching a live picture is not touching the screen.
            keepScreenOn = true
        }
    }
    // Declared before the viewer's effect so it is released after the viewer's
    // sessions have detached from it: effects are disposed in reverse order.
    DisposableEffect(renderer) { onDispose { renderer.release() } }

    // One viewer for the screen's life. It opens a new session for every
    // reconnection and every Try again, and keeps the same renderer throughout.
    val viewer = remember(camera.id) { LiveViewer(video, app.cameras, camera.id) }
    DisposableEffect(viewer) { onDispose { viewer.close() } }
    LaunchedEffect(viewer) { viewer.watch(renderer) }
    val state by viewer.state.collectAsStateWithLifecycle()

    DetailScreen(eyebrow = formatPlate(registrationNumber), title = camera.title) {
        Box(
            Modifier
                .fillMaxWidth()
                .aspectRatio(aspect.coerceIn(TALLEST_ASPECT, WIDEST_ASPECT))
                .rise()
                .background(Color.Black),
        ) {
            AndroidView(factory = { renderer }, modifier = Modifier.fillMaxSize())
            StageOverlay(state, onRetry = viewer::retry)
            CornerMask(Saarthi.colors.canvas)
        }
        NoticeCard(
            stringResource(R.string.camera_watch_recorded),
            NoticeTone.INFO,
            modifier = Modifier.rise(stagger(1)),
            icon = Lucide.eye,
        )
    }
}

/** What sits over the picture: a spinner while connecting or waiting, the reason and a retry on failure, a Live tag while playing. */
@Composable
private fun StageOverlay(state: LiveViewSession.State, onRetry: () -> Unit) {
    when (state) {
        LiveViewSession.State.Playing -> Box(Modifier.fillMaxSize().padding(14.dp)) {
            StatusPill(
                stringResource(R.string.camera_status_live),
                background = Color.Black.copy(alpha = 0.55f),
                ink = Color.White,
                live = true,
                dotColor = Brand.live,
            )
        }
        LiveViewSession.State.Connecting,
        LiveViewSession.State.Starting,
        LiveViewSession.State.Waiting,
        LiveViewSession.State.Reconnecting,
        -> StageMessage {
            RingSpinner(track = Color.White.copy(alpha = 0.2f), head = Color.White, size = 28.dp, stroke = 3.dp)
            Text(
                stringResource(
                    when (state) {
                        LiveViewSession.State.Starting -> R.string.camera_starting
                        LiveViewSession.State.Waiting -> R.string.camera_waiting
                        LiveViewSession.State.Reconnecting -> R.string.camera_reconnecting
                        else -> R.string.camera_connecting
                    },
                ),
                style = SType.body,
                color = Color.White.copy(alpha = 0.85f),
                textAlign = TextAlign.Center,
                modifier = Modifier.widthIn(max = 320.dp),
            )
        }
        is LiveViewSession.State.Failed -> StageMessage {
            LineIcon(
                if (state.reason == LiveFailure.NOT_STREAMING || state.reason == LiveFailure.PHONE_NOT_STARTED) {
                    Lucide.cloudOff
                } else {
                    Lucide.alertTriangle
                },
                size = 26.dp,
                color = Color.White.copy(alpha = 0.85f),
            )
            Text(
                failureText(state),
                style = SType.body,
                color = Color.White.copy(alpha = 0.9f),
                textAlign = TextAlign.Center,
                modifier = Modifier.widthIn(max = 320.dp),
            )
            SaarthiButton(
                stringResource(R.string.ui_try_again),
                onClick = onRetry,
                tone = ButtonTone.WHITE,
                leading = Lucide.refresh,
                height = 44.dp,
                textStyle = SType.buttonSmall,
                modifier = Modifier.widthIn(max = 220.dp),
            )
        }
    }
}

@Composable
private fun StageMessage(content: @Composable () -> Unit) {
    Column(
        Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.7f))
            .padding(20.dp)
            // Read out when it changes, since a blind owner cannot see the spinner stop.
            .semantics { liveRegion = LiveRegionMode.Polite },
        verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) { content() }
}

@Composable
private fun failureText(failed: LiveViewSession.State.Failed): String = when (failed.reason) {
    LiveFailure.NOT_OPENED -> failed.detail ?: stringResource(R.string.camera_failed_generic)
    LiveFailure.NO_GATEWAY -> stringResource(R.string.camera_failed_no_gateway)
    LiveFailure.INSECURE_GATEWAY -> stringResource(R.string.camera_failed_insecure)
    LiveFailure.UNREACHABLE -> stringResource(R.string.camera_failed_unreachable)
    LiveFailure.REFUSED -> stringResource(R.string.camera_failed_refused)
    LiveFailure.NOT_STREAMING -> stringResource(R.string.camera_failed_not_streaming)
    LiveFailure.PHONE_NOT_STARTED -> stringResource(R.string.camera_failed_phone_not_started)
    LiveFailure.LOST -> stringResource(R.string.camera_failed_lost)
    LiveFailure.FAILED -> stringResource(R.string.camera_failed_generic)
}

/**
 * Rounds the stage's corners by painting the page colour over them.
 *
 * The picture is a SurfaceView, which draws on its own surface and ignores
 * Compose's clip; anything drawn after it in the window does sit on top, so
 * masking the corners is how the stage matches the app's rounded cards.
 */
@Composable
private fun CornerMask(color: Color) {
    Canvas(Modifier.fillMaxSize()) {
        val radius = StageRadius.toPx()
        val mask = Path().apply {
            fillType = PathFillType.EvenOdd
            addRect(size.toRect())
            addRoundRect(RoundRect(size.toRect(), CornerRadius(radius, radius)))
        }
        drawPath(mask, color)
    }
}
