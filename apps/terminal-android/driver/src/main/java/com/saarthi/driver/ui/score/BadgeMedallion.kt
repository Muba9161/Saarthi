package com.saarthi.driver.ui.score

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.saarthi.core.network.AchievementDto
import com.saarthi.core.ui.LocalReducedMotion
import com.saarthi.driver.R
import com.saarthi.driver.ui.design.Ease
import com.saarthi.driver.ui.design.LineIcon
import com.saarthi.driver.ui.design.Lucide
import com.saarthi.driver.ui.design.SType
import com.saarthi.driver.ui.design.Saarthi
import com.saarthi.driver.ui.design.pressable
import com.saarthi.driver.ui.design.rememberLoop
import kotlinx.coroutines.delay
import kotlin.math.roundToInt

/**
 * How a badge looks. What it means and how it is earned comes from the server
 * (`ACHIEVEMENT_DEFINITIONS` in `@saarthi/shared`), so only presentation lives here.
 */
internal data class TierFinish(val from: Color, val to: Color, val glow: Color, val label: Int)

internal fun tierFinish(tier: String): TierFinish = when (tier) {
    "GOLD" -> TierFinish(Color(0xFFF5D27A), Color(0xFFB8862B), Color(0x73F5C451), R.string.score_tier_gold)
    "SILVER" -> TierFinish(Color(0xFFE6EBF2), Color(0xFF8D99AB), Color(0x73AABAD0), R.string.score_tier_silver)
    else -> TierFinish(Color(0xFFF0B48A), Color(0xFF9A5B34), Color(0x6BD68C5C), R.string.score_tier_bronze)
}

/** The same icon per badge as the web gallery, from the Lucide set the app carries. */
internal fun badgeIcon(code: String): String = when (code) {
    "FIRST_TRIP" -> Lucide.flag
    "SAFE_DRIVER" -> Lucide.shieldCheck
    "ON_TIME_CHAMPION" -> Lucide.clock
    "CENTURY_TRIPS" -> Lucide.route
    "ZERO_INCIDENT_STREAK" -> Lucide.navigation
    "DOCUMENT_PERFECT" -> Lucide.fileText
    "FUEL_EFFICIENT" -> Lucide.fuel
    "CUSTOMER_FAVOURITE" -> Lucide.sparkles
    "EMERGENCY_HELPER" -> Lucide.shield
    "LONG_HAULER" -> Lucide.truck
    else -> Lucide.sparkles
}

/** A badge in the gallery: the medallion, its name, and how far along it is. */
@Composable
internal fun BadgeTile(badge: AchievementDto, index: Int, onOpen: () -> Unit, modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    val finish = tierFinish(badge.tier)
    val status = if (badge.earned) stringResource(finish.label) else "${(badge.progress * 100).roundToInt()}%"
    Column(
        modifier.pressable(role = Role.Button, label = badge.name, onClick = onOpen),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        BadgeMedallion(badge, size = 76.dp, delayMs = 120 + 70 * index.coerceAtMost(MAX_STAGGER))
        Text(
            badge.name,
            style = SType.captionStrong,
            color = if (badge.earned) c.fg else c.muted,
            textAlign = TextAlign.Center,
            maxLines = 2,
            modifier = Modifier.fillMaxWidth(),
        )
        Text(status, style = SType.micro, color = if (badge.earned) finish.to else c.subtle)
    }
}

/**
 * The medallion itself.
 *
 * Earned: a metal disc in its tier's finish, a soft glow and a slow shine.
 * Not yet: a sunken disc with a lock, and a ring drawn round to show how close.
 * Pressing it leans it toward the finger, and it springs back on release. The
 * lean never claims the touch, so a drag that starts on a badge still scrolls.
 */
@Composable
internal fun BadgeMedallion(badge: AchievementDto, size: Dp, delayMs: Int, modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    val reduced = LocalReducedMotion.current
    val finish = tierFinish(badge.tier)
    // A sliver of progress still reads as progress rather than as a stray dot.
    val progress = badge.progress.toFloat().coerceIn(0f, 1f)
    val ring = if (badge.earned) 1f else if (progress > 0f) progress.coerceAtLeast(MIN_VISIBLE_RING) else 0f

    val arrival = remember { Animatable(if (reduced) 1f else 0f) }
    val sweep = remember { Animatable(if (reduced) ring else 0f) }
    LaunchedEffect(Unit) {
        if (!reduced) {
            delay(delayMs.toLong())
            arrival.animateTo(1f, spring(Spring.DampingRatioMediumBouncy, Spring.StiffnessLow))
        }
    }
    LaunchedEffect(ring) {
        if (!reduced) sweep.animateTo(ring, tween(1_200, delayMs + 200, Ease.out)) else sweep.snapTo(ring)
    }

    var leanX by remember { mutableFloatStateOf(0f) }
    var leanY by remember { mutableFloatStateOf(0f) }
    val tiltX by animateFloatAsState(leanX, spring(Spring.DampingRatioMediumBouncy, Spring.StiffnessLow), label = "tilt-x")
    val tiltY by animateFloatAsState(leanY, spring(Spring.DampingRatioMediumBouncy, Spring.StiffnessLow), label = "tilt-y")
    val shine by rememberLoop(SHINE_PERIOD_MS, Ease.inOut, rest = -1f, label = "badge-shine")
    val glow by rememberLoop(2_400, Ease.standard, reverse = true, rest = 1f, label = "badge-glow")

    Box(
        modifier
            .size(size + RING_GAP * 2)
            .graphicsLayer {
                val grown = arrival.value
                scaleX = 0.4f + 0.6f * grown
                scaleY = 0.4f + 0.6f * grown
                alpha = grown.coerceIn(0f, 1f)
                rotationX = tiltX
                rotationY = tiltY
                cameraDistance = 14f * density
            }
            .then(
                if (reduced) Modifier else Modifier.pointerInput(Unit) {
                    awaitEachGesture {
                        val down = awaitFirstDown(requireUnconsumed = false)
                        lean(down.position, this.size).let { (x, y) -> leanX = x; leanY = y }
                        while (true) {
                            // The final pass sees what the scrolling column took; the lean lets go then.
                            val change = awaitPointerEvent(PointerEventPass.Final).changes.firstOrNull() ?: break
                            if (!change.pressed || change.isConsumed) break
                            lean(change.position, this.size).let { (x, y) -> leanX = x; leanY = y }
                        }
                        leanX = 0f
                        leanY = 0f
                    }
                },
            ),
        contentAlignment = Alignment.Center,
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val stroke = RING_STROKE.toPx()
            val inset = stroke / 2f
            val arc = Size(this.size.width - stroke, this.size.height - stroke)
            drawArc(c.track, 0f, 360f, false, Offset(inset, inset), arc, style = Stroke(stroke))
            // A round-capped arc of no length still draws a dot, so nothing is drawn at zero.
            if (sweep.value > 0.005f) {
                drawArc(
                    Brush.sweepGradient(listOf(finish.from, finish.to, finish.from)),
                    -90f,
                    360f * sweep.value,
                    false,
                    Offset(inset, inset),
                    arc,
                    style = Stroke(stroke, cap = StrokeCap.Round),
                )
            }
        }
        val disc = Modifier
            .size(size)
            .then(
                if (badge.earned) {
                    Modifier.drawBehind {
                        drawCircle(finish.glow.copy(alpha = finish.glow.alpha * (0.55f + 0.45f * glow)), radius = this.size.minDimension * 0.62f)
                    }
                } else {
                    Modifier
                },
            )
            .clip(CircleShape)
        if (badge.earned) {
            Box(
                disc
                    .background(Brush.linearGradient(listOf(finish.from, finish.to)))
                    .border(2.dp, Color.White.copy(alpha = 0.45f), CircleShape)
                    .drawWithContent {
                        drawContent()
                        if (shine >= 0f) {
                            val band = this.size.width * 0.5f
                            val x = -band + (this.size.width + band * 2f) * shine
                            drawRect(
                                Brush.linearGradient(
                                    listOf(Color.Transparent, Color.White.copy(alpha = 0.55f), Color.Transparent),
                                    start = Offset(x - band, 0f),
                                    end = Offset(x, this.size.height),
                                ),
                            )
                        }
                    },
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    Modifier
                        .size(size * 0.7f)
                        .clip(CircleShape)
                        .background(Color.Black.copy(alpha = 0.10f)),
                    contentAlignment = Alignment.Center,
                ) {
                    LineIcon(badgeIcon(badge.code), size = size * 0.36f, color = Color.White, stroke = 2.2f)
                }
            }
        } else {
            Box(
                disc
                    .background(c.sunken)
                    .border(1.dp, c.border, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                LineIcon(badgeIcon(badge.code), size = size * 0.34f, color = c.subtle, stroke = 2f)
            }
            Box(
                Modifier
                    .align(Alignment.BottomEnd)
                    .padding(end = size * 0.06f, bottom = size * 0.06f)
                    .size(size * 0.3f)
                    .clip(CircleShape)
                    .background(c.card)
                    .border(1.dp, c.border, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                LineIcon(Lucide.lock, size = size * 0.15f, color = c.muted, stroke = 2.2f)
            }
        }
    }
}

/** Degrees to lean so the side under the finger dips, as a coin pressed at its edge would. */
private fun lean(position: Offset, size: IntSize): Pair<Float, Float> {
    if (size.width == 0 || size.height == 0) return 0f to 0f
    val dx = (position.x / size.width - 0.5f).coerceIn(-0.5f, 0.5f)
    val dy = (position.y / size.height - 0.5f).coerceIn(-0.5f, 0.5f)
    return (dy * -2f * MAX_LEAN) to (dx * 2f * MAX_LEAN)
}

private val RING_GAP = 7.dp
private val RING_STROKE = 3.dp
private const val MAX_LEAN = 14f
private const val MIN_VISIBLE_RING = 0.04f
private const val SHINE_PERIOD_MS = 3_600
private const val MAX_STAGGER = 8
