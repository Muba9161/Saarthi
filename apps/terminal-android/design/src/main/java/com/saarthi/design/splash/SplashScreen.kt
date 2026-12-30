package com.saarthi.design.splash

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.util.lerp
import com.saarthi.design.AppName
import com.saarthi.design.Ease
import com.saarthi.design.R
import com.saarthi.design.Saarthi
import com.saarthi.design.SystemBars
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * The first thing anybody sees, and the same splash as Vahak's website: an
 * orange disc rises and fills the screen, and the name comes up letter by
 * letter. Whoever shows it lifts it away with [splashLift].
 *
 * The figures are the website's own, from the `.splash` rules in
 * `apps/web/index.html`; change them there and here together. One thing is this
 * app's: the mark is on screen from the first frame, in the middle, because
 * that is where Android's own splash has just been showing it.
 *
 * [onOpened] says the name is up, or that a tap asked to be let past. Without
 * [opening] the splash is simply there, for a wait that is not a launch.
 * [above] is drawn over the disc, for a festival's garland.
 */
@Composable
fun SplashScreen(
    above: @Composable BoxScope.() -> Unit = {},
    opening: Boolean = true,
    onOpened: () -> Unit = {},
) {
    val reduced = Saarthi.reducedMotion
    val clock = remember { Animatable(if (opening && !reduced) 0f else OPENING_MS) }
    var waiting by remember { mutableStateOf(!opening) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        if (clock.value < OPENING_MS) clock.animateTo(OPENING_MS, tween(OPENING_MS.toInt(), easing = LinearEasing)) else delay(STILL_MS)
        onOpened()
    }
    LaunchedEffect(Unit) {
        delay(WAIT_AFTER_MS)
        waiting = true
    }

    // The top of the disc is its palest part, so the clock over it is dark.
    SystemBars(lightContent = false)

    BoxWithConstraints(
        Modifier
            .fillMaxSize()
            .clipToBounds()
            .background(Dawn)
            .clickable(remember { MutableInteractionSource() }, indication = null) {
                scope.launch {
                    clock.snapTo(OPENING_MS)
                    onOpened()
                }
            }
            .clearAndSetSemantics { contentDescription = AppName.APP },
    ) {
        Disc(maxOf(maxWidth, maxHeight) * 0.6f, clock = { clock.value }, Modifier.align(Alignment.Center))
        above()
        Mark(
            clock = { clock.value },
            // Its place is measured from the middle of the screen to its own top edge.
            climb = (maxWidth * 0.2f).coerceIn(150.dp, 240.dp) - MARK_HEIGHT / 2,
            modifier = Modifier.align(Alignment.Center),
        )
        Name((maxWidth * 0.084f).coerceIn(44.dp, 128.dp), clock = { clock.value }, Modifier.align(Alignment.Center))
        if (waiting) {
            WaitLine(moving = !reduced, Modifier.align(Alignment.BottomCenter).padding(bottom = maxHeight * 0.12f))
        }
    }
}

/** The disc: up from below the screen, a breath, then out past every corner. */
@Composable
private fun Disc(diameter: Dp, clock: () -> Float, modifier: Modifier) {
    Box(
        modifier
            .requiredSize(diameter)
            .graphicsLayer {
                val time = clock() / OPENING_MS
                val shift: Float
                val scale: Float
                if (time < DISC_PAUSE) {
                    val part = DiscEase.transform(time / DISC_PAUSE)
                    shift = lerp(1.2f, 0.38f, part)
                    scale = lerp(0.5f, 0.8f, part)
                } else {
                    val part = DiscEase.transform((time - DISC_PAUSE) / (1f - DISC_PAUSE))
                    shift = lerp(0.38f, 0f, part)
                    scale = lerp(0.8f, 2.6f, part)
                }
                translationY = size.height * shift
                scaleX = scale
                scaleY = scale
            }
            .drawWithCache {
                val fill = Brush.radialGradient(
                    *DiscColors,
                    center = Offset(size.width / 2f, size.height * 0.24f),
                    // To the far corner of its square, as a browser measures it.
                    radius = Offset(size.width * 0.5f, size.height * 0.76f).getDistance(),
                )
                onDrawBehind { drawCircle(fill) }
            },
    )
}

/** The company's mark on its white tile, climbing from the middle to its place above the name. */
@Composable
private fun Mark(clock: () -> Float, climb: Dp, modifier: Modifier) {
    Box(
        modifier
            .graphicsLayer { translationY = -climb.toPx() * rising(clock(), startMs = 100f, lengthMs = 700f) }
            .size(MARK_WIDTH, MARK_HEIGHT)
            .background(Color.White, RoundedCornerShape(20.dp)),
        contentAlignment = Alignment.Center,
    ) {
        Image(painterResource(R.drawable.brand_mark), contentDescription = null, Modifier.size(78.dp, 47.dp))
    }
}

/** The name, one letter after another. */
@Composable
private fun Name(size: Dp, clock: () -> Float, modifier: Modifier) {
    // A drawing of the name rather than words to read, so it ignores the phone's text size.
    val inSp = with(LocalDensity.current) { size.toSp() }
    val style = TextStyle(color = Color.White, fontFamily = Poppins, fontWeight = FontWeight.Bold, fontSize = inSp, lineHeight = inSp)
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(size * -0.055f)) {
        AppName.APP.forEachIndexed { index, letter ->
            Text(
                letter.toString(),
                style = style,
                modifier = Modifier.graphicsLayer {
                    val part = rising(clock(), startMs = 1_000f + index * 50f, lengthMs = 600f)
                    alpha = part
                    translationY = this.size.height * 0.6f * (1f - part)
                },
            )
        }
    }
}

/** Only a slow start sees this: something still moves while it waits. */
@Composable
private fun WaitLine(moving: Boolean, modifier: Modifier) {
    val run = if (moving) {
        rememberInfiniteTransition(label = "splash-wait")
            .animateFloat(-1f, 2.5f, infiniteRepeatable(tween(1_300, easing = Ease.inOut)), label = "splash-wait")
    } else {
        null
    }
    Box(modifier.size(160.dp, 4.dp).clipToBounds().background(Color.White.copy(alpha = 0.35f))) {
        Box(
            Modifier
                .fillMaxHeight()
                .fillMaxWidth(0.4f)
                .graphicsLayer { translationX = size.width * (run?.value ?: 0f) }
                .background(Color.White),
        )
    }
}

/** How far one piece has come up, `0..1`, at [ms] into the opening. */
private fun rising(ms: Float, startMs: Float, lengthMs: Float): Float =
    RiseEase.transform(((ms - startMs) / lengthMs).coerceIn(0f, 1f))

/** From the first frame until the disc has filled the screen and the name is up. */
private const val OPENING_MS = 1_900f

/** How long it stays when nothing is to move, so it is seen rather than flashed. */
private const val STILL_MS = 700L
private const val WAIT_AFTER_MS = 3_000L

/** Where the disc pauses, as a share of the opening. */
private const val DISC_PAUSE = 0.55f

/** The tile, exactly as `splash_tile.xml` draws it for Android's own splash. */
private val MARK_WIDTH = 114.dp
private val MARK_HEIGHT = 75.dp

private val Dawn = Color(0xFFF3EFEC)
private val DiscColors = arrayOf(
    0f to Color(0xFFFFCB9C),
    0.24f to Color(0xFFFF8F42),
    0.5f to Color(0xFFFF6200),
    0.74f to Color(0xFFC24700),
    1f to Color(0xFF5E2200),
)

private val DiscEase: Easing = CubicBezierEasing(0.7f, 0f, 0.2f, 1f)
private val RiseEase: Easing = CubicBezierEasing(0.2f, 0.8f, 0.2f, 1f)

/** The website's typeface, for the name on the splash and nothing else; its Latin letters only. */
private val Poppins = FontFamily(Font(R.font.poppins_bold, FontWeight.Bold))
