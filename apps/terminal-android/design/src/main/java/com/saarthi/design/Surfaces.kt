package com.saarthi.design

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

/** Night's light falls a little off straight down; every gradient here says its angle the way CSS does. */
internal fun angled(size: Size, degrees: Double, vararg stops: Pair<Float, Color>): Brush {
    val angle = Math.toRadians(degrees)
    val dx = sin(angle).toFloat()
    val dy = -cos(angle).toFloat()
    val half = (abs(size.width * dx) + abs(size.height * dy)) / 2f
    val centre = Offset(size.width / 2f, size.height / 2f)
    return Brush.linearGradient(
        *stops,
        start = centre - Offset(dx * half, dy * half),
        end = centre + Offset(dx * half, dy * half),
    )
}

/** Paint a gradient behind this, built once for each size. */
private fun Modifier.angledFill(degrees: Double, vararg stops: Pair<Float, Color>): Modifier =
    drawWithCache {
        val brush = angled(size, degrees, *stops)
        onDrawBehind { drawRect(brush) }
    }

/** The ground of a whole screen. */
@Composable
fun Modifier.page(): Modifier {
    val c = Saarthi.colors
    return angledFill(170.0, 0f to c.pageTop, 0.45f to c.canvas, 1f to c.pageEnd)
}

/**
 * The design's card: a fall of light from the top left, a hairline and a soft shadow.
 *
 * A card in any other [color] than the theme's own is filled flat with it, and
 * one ringed in `input` is something to type or choose in, so it is sunk into
 * the page instead of standing on it.
 */
@Composable
fun Modifier.card(
    radius: Dp = 26.dp,
    color: Color = Saarthi.colors.card,
    ring: Color = Saarthi.colors.ring,
    elevated: Boolean = true,
): Modifier {
    val c = Saarthi.colors
    val shape = RoundedCornerShape(radius)
    val fill = when {
        ring == c.input -> Modifier.background(c.field)
        color == c.card || color == c.elevated -> Modifier.angledFill(150.0, 0f to c.cardTop, 1f to c.cardEnd)
        else -> Modifier.background(color)
    }
    return this
        .then(if (elevated) Modifier.softShadow(shape, if (c.dark) 7.dp else 4.dp) else Modifier)
        .clip(shape)
        .then(fill)
        .border(1.dp, ring, shape)
}

/**
 * Standing a little proud of the page: round buttons, icon wells, the button in
 * the middle of the tab bar.
 */
@Composable
fun Modifier.raised(shape: Shape = CircleShape): Modifier {
    val c = Saarthi.colors
    val edge = if (c.dark) Color.White.copy(alpha = 0.11f) else Color.White
    return this
        .softShadow(shape, if (c.dark) 6.dp else 3.dp)
        .clip(shape)
        .angledFill(145.0, 0f to c.raisedTop, 1f to c.raisedEnd)
        .border(1.dp, Brush.linearGradient(listOf(edge, edge.copy(alpha = 0f))), shape)
}

/** The orange of a filled button, a chosen segment and a progress bar. */
@Composable
fun Modifier.actionFill(shape: Shape = CircleShape): Modifier {
    val c = Saarthi.colors
    return clip(shape).angledFill(100.0, 0f to c.action, 1f to c.actionEnd)
}

/** A shadow in the theme's own darkness. */
@Composable
internal fun Modifier.softShadow(shape: Shape, elevation: Dp): Modifier =
    shadow(elevation, shape, ambientColor = Color.Black.copy(alpha = 0.5f), spotColor = Saarthi.colors.shadow)

/** A padded card holding a column — most of what a tab is made of. */
@Composable
fun SaarthiCard(
    modifier: Modifier = Modifier,
    radius: Dp = 26.dp,
    padding: PaddingValues = PaddingValues(18.dp),
    spacing: Dp = 12.dp,
    color: Color = Saarthi.colors.card,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        modifier
            .card(radius = radius, color = color)
            .padding(padding),
        verticalArrangement = Arrangement.spacedBy(spacing),
        content = content,
    )
}

/** The quiet line above a title. */
@Composable
fun Eyebrow(
    text: String,
    modifier: Modifier = Modifier,
    color: Color = Saarthi.colors.muted,
    align: TextAlign? = null,
    maxLines: Int = Int.MAX_VALUE,
) {
    Text(
        text,
        style = SType.eyebrow,
        color = color,
        modifier = modifier,
        textAlign = align,
        maxLines = maxLines,
        overflow = TextOverflow.Ellipsis,
    )
}

/** The label above a group of rows: "Your work", "Language". */
@Composable
fun GroupLabel(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        style = SType.section,
        color = Saarthi.colors.fg,
        modifier = modifier.padding(start = 2.dp, end = 4.dp, top = 12.dp, bottom = 2.dp),
    )
}

/**
 * An icon on its own small ground.
 *
 * On a tint it is Night's raised round button and the icon's [ink] says what it
 * means; any other [well] is painted as it is given.
 */
@Composable
fun IconWell(
    path: String,
    well: Color,
    ink: Color,
    modifier: Modifier = Modifier,
    size: Dp = 46.dp,
    radius: Dp = 14.dp,
    iconSize: Dp = 21.dp,
    stroke: Float = 1.8f,
    shape: Shape = RoundedCornerShape(radius),
) {
    val raised = Saarthi.colors.isTint(well)
    Box(
        modifier
            .size(size)
            .then(if (raised) Modifier.raised() else Modifier.clip(shape).background(well)),
        contentAlignment = Alignment.Center,
    ) {
        LineIcon(path, size = iconSize, color = ink, stroke = stroke)
    }
}

/** A hairline under a row, inset the way the design draws `inset 0 -1px 0`. */
fun Modifier.bottomRule(color: Color, show: Boolean = true): Modifier =
    if (!show) this else drawBehind {
        drawLine(
            color = color,
            start = Offset(0f, size.height - 0.5.dp.toPx()),
            end = Offset(size.width, size.height - 0.5.dp.toPx()),
            strokeWidth = 1.dp.toPx(),
        )
    }

/** A hairline above a block. */
fun Modifier.topRule(color: Color): Modifier = drawBehind {
    drawLine(color, Offset(0f, 0.5.dp.toPx()), Offset(size.width, 0.5.dp.toPx()), 1.dp.toPx())
}
