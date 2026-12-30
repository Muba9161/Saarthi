package com.saarthi.design

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/*
 * What every home is made of, the driver's and the owners' alike: one large
 * card with the vehicle on it, three figures across, round quick actions, and
 * a card of rows.
 */

/**
 * The card a home opens with: one figure, a line under it, a line at its foot,
 * and the vehicle it is about standing in the ember light.
 *
 * It stays graphite in the light theme too, so its words are always white.
 */
@Composable
fun HeroCard(
    figure: String,
    line: String,
    modifier: Modifier = Modifier,
    foot: String? = null,
    @DrawableRes picture: Int? = null,
    figureStyle: TextStyle = SType.figure,
    description: String? = null,
    onClick: (() -> Unit)? = null,
    corner: (@Composable () -> Unit)? = null,
) {
    val shape = RoundedCornerShape(26.dp)
    Box(
        modifier
            .fillMaxWidth()
            .height(190.dp)
            .softShadow(shape, 10.dp)
            .brandGradient(shape)
            .border(1.dp, Color.White.copy(alpha = 0.07f), shape)
            .then(if (onClick != null) Modifier.pressable(scale = 0.98f, label = description, onClick = onClick) else Modifier),
    ) {
        picture?.let { rememberPhoto(it) }?.let {
            Image(
                it,
                contentDescription = null,
                contentScale = ContentScale.Fit,
                alignment = Alignment.BottomEnd,
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(end = 8.dp, bottom = 10.dp)
                    .size(width = 178.dp, height = 128.dp),
            )
        }
        Column(Modifier.fillMaxSize().padding(start = 22.dp, end = 20.dp, top = 18.dp, bottom = 18.dp), verticalArrangement = Arrangement.SpaceBetween) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Figure(figure, figureStyle)
                    Text(line, style = SType.body, color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
                corner?.invoke()
            }
            // Beside the vehicle, never across it.
            foot?.let { Text(it, style = SType.rowTitle, color = Color.White, maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.width(112.dp)) }
        }
    }
}

/** The card's figure on one line, smaller where it would not fit: a number plate with its end cut off names no vehicle. */
@Composable
private fun Figure(text: String, style: TextStyle) = FitText(text, style, Color.White, SMALLEST_FIGURE)

private val SMALLEST_FIGURE = 15.sp

/** Figures standing side by side, all as tall as the tallest. */
@Composable
fun StatRow(modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) =
    Row(modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(10.dp), content = content)

/**
 * One figure of three. The one that needs the person is [highlighted]: a card
 * of solid orange, so it is found without reading the other two.
 */
@Composable
fun RowScope.StatCard(
    label: String,
    value: String,
    line: String? = null,
    highlighted: Boolean = false,
    onClick: (() -> Unit)? = null,
) {
    val c = Saarthi.colors
    val shape: Shape = RoundedCornerShape(26.dp)
    Column(
        Modifier
            .weight(1f)
            .fillMaxHeight()
            .then(if (highlighted) Modifier.actionFill(shape) else Modifier.card())
            .then(if (onClick != null) Modifier.pressable(scale = 0.97f, onClick = onClick) else Modifier)
            .defaultMinSize(minHeight = 92.dp)
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterVertically),
    ) {
        Text(label, style = SType.small, color = if (highlighted) c.onAction else c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(value, style = SType.headerTitle, color = if (highlighted) c.onAction else c.fg, maxLines = 1, overflow = TextOverflow.Ellipsis)
        line?.let { Text(it, style = SType.caption, color = if (highlighted) c.onAction else c.fg, maxLines = 2, overflow = TextOverflow.Ellipsis) }
    }
}

/** A round button with its word under it: one of four across a home. [count] marks something waiting behind it. */
@Composable
fun RowScope.QuickCircle(icon: String, label: String, count: Int = 0, onClick: () -> Unit) {
    val c = Saarthi.colors
    Column(
        Modifier
            .weight(1f)
            .pressable(scale = 0.94f, label = label, onClick = onClick),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(9.dp),
    ) {
        Box(Modifier.size(58.dp).raised(), contentAlignment = Alignment.Center) {
            LineIcon(icon, size = 24.dp, color = c.fg, stroke = 1.8f)
            if (count > 0) UnreadCount(count)
        }
        Text(label, style = SType.smallStrong, color = c.fg, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

/**
 * A kind of thing to ask for, with the vehicle that brings it: one of two
 * across.
 */
@Composable
fun RowScope.PictureCard(label: String, @DrawableRes picture: Int, description: String? = null, onClick: () -> Unit) {
    Box(
        Modifier
            .weight(1f)
            .height(144.dp)
            .card()
            .pressable(scale = 0.97f, label = description ?: label, onClick = onClick),
    ) {
        Text(label, style = SType.cardTitle, color = Saarthi.colors.fg, maxLines = 1, modifier = Modifier.padding(start = 16.dp, top = 14.dp))
        rememberPhoto(picture)?.let {
            Image(
                it,
                contentDescription = null,
                contentScale = ContentScale.Fit,
                alignment = Alignment.BottomEnd,
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(end = 10.dp, bottom = 10.dp)
                    .size(width = 120.dp, height = 86.dp),
            )
        }
    }
}

/**
 * One row of a card of rows: a round icon, a title with a line under it, and a word or an arrow at the end.
 *
 * [onClick] stays last: a block written after the call is the press. Were
 * [control] last, that block would be drawn instead, and run at once.
 */
@Composable
fun InfoRow(
    icon: String,
    title: String,
    detail: String?,
    modifier: Modifier = Modifier,
    end: String? = null,
    endColor: Color = Saarthi.colors.fg,
    ink: Color = Saarthi.colors.primary,
    divider: Boolean = false,
    control: (@Composable () -> Unit)? = null,
    onClick: (() -> Unit)? = null,
) {
    val c = Saarthi.colors
    Row(
        modifier
            .fillMaxWidth()
            .bottomRule(c.border, show = divider)
            .then(if (onClick != null) Modifier.pressable(scale = 0.99f, label = title, onClick = onClick) else Modifier)
            .heightIn(min = 64.dp)
            .padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(13.dp),
    ) {
        IconWell(icon, well = c.primarySoft, ink = ink)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = SType.rowTitle, color = c.fg, maxLines = 2, overflow = TextOverflow.Ellipsis)
            detail?.let { Text(it, style = SType.small, color = c.muted, maxLines = 3, overflow = TextOverflow.Ellipsis) }
        }
        when {
            control != null -> control()
            end != null -> Text(end, style = SType.rowTitle, color = endColor, maxLines = 1)
            onClick != null -> LineIcon(Lucide.chevronRight, size = 18.dp, color = c.subtle)
        }
    }
}

/** The word in a hero card's corner: "Live", with its dot breathing while it is true. */
@Composable
fun HeroWord(text: String, dot: Color, live: Boolean, modifier: Modifier = Modifier, dotSize: Dp = 8.dp) {
    Row(modifier.offset(y = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
        LiveDot(dot, size = dotSize, breathing = live)
        Text(text, style = SType.smallStrong, color = Color.White, maxLines = 1)
    }
}
