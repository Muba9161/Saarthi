package com.saarthi.driver.ui.score

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import com.saarthi.core.network.StreakDto
import com.saarthi.core.ui.LocalReducedMotion
import com.saarthi.driver.R
import com.saarthi.driver.ui.design.Brand
import com.saarthi.driver.ui.design.Ease
import com.saarthi.driver.ui.design.Eyebrow
import com.saarthi.driver.ui.design.IconWell
import com.saarthi.driver.ui.design.LineIcon
import com.saarthi.driver.ui.design.Lucide
import com.saarthi.driver.ui.design.SType
import com.saarthi.driver.ui.design.Saarthi
import com.saarthi.driver.ui.design.card
import com.saarthi.driver.ui.design.pressable
import com.saarthi.driver.ui.design.rememberLoop
import kotlinx.coroutines.delay
import kotlin.math.roundToInt

/**
 * The clean-driving streak as a road: milestones are stops along it, the part
 * already driven is drawn in, and a truck sits where the driver is now.
 *
 * Tapping a stop says what it is; the next one is chosen to begin with. The
 * road's shape and the stops' spacing match the web dashboard's.
 */
@Composable
internal fun StreakRoad(streak: StreakDto, modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    val milestones = streak.milestones
    var selected by rememberSaveable(milestones) { mutableStateOf(streak.next ?: milestones.lastOrNull()) }

    Column(
        modifier
            .fillMaxWidth()
            .card()
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            IconWell(Lucide.route, well = c.successSoft, ink = c.success, size = 44.dp, radius = 14.dp)
            Column(Modifier.weight(1f)) {
                Eyebrow(stringResource(R.string.score_streak_title))
                Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    CountUp(streak.current, style = SType.metric, color = c.fg)
                    Text(
                        pluralStringResource(R.plurals.score_streak_unit, streak.current),
                        style = SType.small,
                        color = c.muted,
                        modifier = Modifier.padding(bottom = 3.dp),
                    )
                }
            }
        }

        if (milestones.isNotEmpty()) {
            Road(streak, selected) { selected = it }
        }

        val next = streak.next
        Text(
            when {
                streak.current == 0 -> stringResource(R.string.score_streak_start)
                next == null -> stringResource(R.string.score_streak_top)
                else -> {
                    val left = next - streak.current
                    pluralStringResource(R.plurals.score_streak_to_next, left, left, next)
                }
            },
            style = SType.small,
            color = c.muted,
        )
    }
}

@Composable
private fun Road(streak: StreakDto, selected: Int?, onSelect: (Int) -> Unit) {
    val c = Saarthi.colors
    val reduced = LocalReducedMotion.current
    val milestones = streak.milestones
    val stops = remember(milestones) { stopFractions(milestones.size) }
    val target = remember(streak.current, milestones) { fractionFor(streak.current, milestones, stops) }
    val travelled = remember { Animatable(if (reduced) target else 0f) }
    LaunchedEffect(target) {
        if (reduced) travelled.snapTo(target) else travelled.animateTo(target, tween(1_600, 250, Ease.out))
    }
    val bob by rememberLoop(900, Ease.inOut, reverse = true, rest = 0.5f, label = "truck-bob")
    val drift by rememberLoop(1_400, label = "lane-drift", rest = 0f)
    val density = LocalDensity.current

    BoxWithConstraints(
        Modifier
            .fillMaxWidth()
            .height(ROAD_HEIGHT),
    ) {
        val width = constraints.maxWidth.toFloat()
        val height = constraints.maxHeight.toFloat()
        val road = remember(width, height) {
            with(density) { roadPath(width, height, top = ROAD_TOP.toPx(), bottom = ROAD_BOTTOM.toPx()) }
        }
        val measure = remember(road) { PathMeasure().apply { setPath(road, false) } }
        val length = measure.length
        val driven = remember { Path() }

        Canvas(Modifier.fillMaxSize()) {
            val wide = 16.dp.toPx()
            drawPath(road, c.borderStrong, style = Stroke(wide, cap = StrokeCap.Round))
            drawPath(road, c.track, style = Stroke(wide - 3.dp.toPx(), cap = StrokeCap.Round))
            val dash = 9.dp.toPx()
            drawPath(
                road,
                c.card,
                style = Stroke(1.5.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(dash, dash), -drift * dash * 2f)),
            )
            if (travelled.value > 0.003f) {
                driven.reset()
                measure.getSegment(0f, length * travelled.value, driven, true)
                drawPath(driven, Brand.saffron.copy(alpha = 0.18f), style = Stroke(wide + 6.dp.toPx(), cap = StrokeCap.Round))
                drawPath(
                    driven,
                    Brush.horizontalGradient(listOf(c.success, Brand.saffron), startX = 0f, endX = width * travelled.value.coerceAtLeast(0.2f)),
                    style = Stroke(6.dp.toPx(), cap = StrokeCap.Round),
                )
            }
        }

        stops.forEachIndexed { index, at ->
            val count = milestones[index]
            val point = measure.getPosition(length * at)
            StreakStop(
                count = count,
                reached = count in streak.reached,
                next = count == streak.next,
                chosen = count == selected,
                delayMs = 500 + index * 140,
                onClick = { onSelect(count) },
                modifier = Modifier.offset {
                    val half = with(density) { (STOP_SIZE / 2).roundToPx() }
                    IntOffset(point.x.roundToInt() - half, point.y.roundToInt() - half)
                },
            )
        }

        val here = measure.getPosition(length * travelled.value)
        TruckPin(
            Modifier.offset {
                val half = with(density) { (PIN_SIZE / 2).roundToPx() }
                // The stand reaches the road, so the truck rides above the stops rather than on them.
                val lift = with(density) { (PIN_SIZE + PIN_STAND).roundToPx() + (bob * 3.dp.toPx()).roundToInt() }
                IntOffset(here.x.roundToInt() - half, here.y.roundToInt() - lift)
            },
        )
    }

    StopCaption(streak, selected)
}

/** One milestone: ticked once reached, ringed and pulsing while it is next, a plain stop after. */
@Composable
private fun StreakStop(
    count: Int,
    reached: Boolean,
    next: Boolean,
    chosen: Boolean,
    delayMs: Int,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = Saarthi.colors
    val reduced = LocalReducedMotion.current
    val pop = remember { Animatable(if (reduced) 1f else 0f) }
    LaunchedEffect(Unit) {
        if (!reduced) {
            delay(delayMs.toLong())
            pop.animateTo(1f, spring(Spring.DampingRatioMediumBouncy, Spring.StiffnessMediumLow))
        }
    }
    val pulse by rememberLoop(1_600, Ease.out, rest = 0f, label = "stop-pulse")
    val label = when {
        reached -> stringResource(R.string.score_streak_stop_reached, count)
        next -> stringResource(R.string.score_streak_stop_next, count)
        else -> stringResource(R.string.score_streak_stop, count)
    }

    Box(
        modifier
            .size(STOP_SIZE)
            .graphicsLayer {
                val grown = pop.value
                scaleX = grown * if (chosen) 1.12f else 1f
                scaleY = grown * if (chosen) 1.12f else 1f
            }
            .semantics {
                contentDescription = label
                selected = chosen
            }
            .pressable(role = Role.Button, label = label, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        if (next && pulse > 0f) {
            Box(
                Modifier
                    .size(STOP_SIZE)
                    .graphicsLayer {
                        scaleX = 1f + pulse * 0.7f
                        scaleY = 1f + pulse * 0.7f
                        alpha = 1f - pulse
                    }
                    .clip(CircleShape)
                    .background(Brand.saffron.copy(alpha = 0.35f)),
            )
        }
        Box(
            Modifier
                .size(STOP_SIZE)
                .clip(CircleShape)
                .background(if (reached) c.success else c.card)
                .border(
                    width = if (chosen || next) 2.5.dp else 1.5.dp,
                    color = when {
                        reached -> Color.White.copy(alpha = 0.7f)
                        next -> Brand.saffron
                        else -> c.borderStrong
                    },
                    shape = CircleShape,
                ),
            contentAlignment = Alignment.Center,
        ) {
            if (reached) {
                LineIcon(Lucide.check, size = 14.dp, color = Color.White, stroke = 3f)
            } else {
                Text(count.toString(), style = SType.microStrong, color = if (next) Brand.saffron else c.muted)
            }
        }
    }
}

/** The truck riding the road, on a small plinth so it never hides a stop. */
@Composable
private fun TruckPin(modifier: Modifier = Modifier) {
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
            Modifier
                .size(PIN_SIZE)
                .clip(RoundedCornerShape(10.dp))
                .background(Brush.linearGradient(listOf(Brand.navyBright, Brand.navy)))
                .border(1.5.dp, Color.White.copy(alpha = 0.5f), RoundedCornerShape(10.dp)),
            contentAlignment = Alignment.Center,
        ) {
            LineIcon(Lucide.truck, size = 16.dp, color = Color.White, stroke = 2.2f)
        }
        Box(
            Modifier
                .size(width = 2.dp, height = PIN_STAND)
                .background(Brand.navy.copy(alpha = 0.5f)),
        )
    }
}

/** What the chosen stop means, sliding in whenever another is tapped. */
@Composable
private fun StopCaption(streak: StreakDto, selected: Int?) {
    val c = Saarthi.colors
    if (selected == null) return
    AnimatedContent(
        targetState = selected,
        transitionSpec = {
            (fadeIn(tween(260)) + slideInVertically(tween(320, easing = Ease.out)) { it / 3 }) togetherWith fadeOut(tween(160))
        },
        label = "stop-caption",
    ) { count ->
        val reached = count in streak.reached
        Row(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(14.dp))
                .background(if (reached) c.successBg else c.sunken)
                .padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            LineIcon(if (reached) Lucide.check else Lucide.flag, size = 16.dp, color = if (reached) c.success else c.muted)
            Text(
                when {
                    reached -> stringResource(R.string.score_streak_stop_reached, count)
                    count == streak.next -> stringResource(R.string.score_streak_stop_next, count)
                    else -> stringResource(R.string.score_streak_stop, count)
                },
                style = SType.smallStrong,
                color = if (reached) c.success else c.fg,
            )
        }
    }
}

/** A number counting up from zero to [value] when it first appears. */
@Composable
internal fun CountUp(value: Int, style: androidx.compose.ui.text.TextStyle, color: Color, modifier: Modifier = Modifier) {
    val reduced = LocalReducedMotion.current
    val shown = remember { Animatable(if (reduced) value.toFloat() else 0f) }
    LaunchedEffect(value) {
        if (reduced) shown.snapTo(value.toFloat()) else shown.animateTo(value.toFloat(), tween(1_200, 150, Ease.out))
    }
    Text(shown.value.roundToInt().toString(), style = style, color = color, modifier = modifier)
}

/**
 * The road, after the web dashboard's 1000 × 160 drawing,
 * `M 30 110 C 180 45, 300 150, 480 100 S 780 45, 970 90`.
 *
 * Its height is stretched into the band between [top] and [bottom] rather than
 * scaled with the width: the curve only ever uses a third of the drawing's
 * height, and a phone is narrow, so a straight scale leaves it flat with empty
 * card above and below.
 */
private fun roadPath(width: Float, height: Float, top: Float, bottom: Float): Path {
    val sx = width / 1000f
    val band = (height - top - bottom).coerceAtLeast(1f)
    fun y(v: Float) = top + (v - CURVE_LOW) / (CURVE_HIGH - CURVE_LOW) * band
    return Path().apply {
        moveTo(30f * sx, y(110f))
        cubicTo(180f * sx, y(45f), 300f * sx, y(150f), 480f * sx, y(100f))
        // `S` mirrors the previous control point (300,150) about (480,100).
        cubicTo(660f * sx, y(50f), 780f * sx, y(45f), 970f * sx, y(90f))
    }
}

/** The highest and lowest points the curve itself reaches in the drawing (its control points go further). */
private const val CURVE_LOW = 59f
private const val CURVE_HIGH = 114f

/** Where each stop sits along the road: spread from 10% to 92%, as on the web. */
private fun stopFractions(count: Int): List<Float> =
    List(count) { index -> 0.1f + 0.82f * index / maxOf(1, count - 1) }

/** How far along the road a streak is: straight-line between the stops either side of it. */
private fun fractionFor(streak: Int, milestones: List<Int>, stops: List<Float>): Float {
    if (streak <= 0) return 0f
    var previousCount = 0
    var previousAt = 0f
    milestones.forEachIndexed { index, count ->
        val at = stops[index]
        if (streak <= count) return previousAt + (streak - previousCount).toFloat() / (count - previousCount) * (at - previousAt)
        previousCount = count
        previousAt = at
    }
    return 1f
}

private val ROAD_HEIGHT = 120.dp
/** Room above the road for the truck, and below it for the lowest stop. */
private val ROAD_TOP = 56.dp
private val ROAD_BOTTOM = 20.dp
private val PIN_STAND = 18.dp
private val STOP_SIZE = 28.dp
private val PIN_SIZE = 30.dp
