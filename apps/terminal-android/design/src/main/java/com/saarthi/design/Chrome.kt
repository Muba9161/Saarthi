package com.saarthi.design

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.saarthi.design.R

/**
 * The bar over an opened screen: back on the left, its title in the middle, one
 * more round button on the right when the screen has one.
 */
@Composable
fun ScreenBar(
    title: String,
    onBack: (() -> Unit)?,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    subtitleColor: Color = Saarthi.colors.muted,
    backIcon: String = Lucide.chevronLeft,
    backLabel: String = stringResource(R.string.action_back),
    trailing: (@Composable () -> Unit)? = null,
) {
    val c = Saarthi.colors
    Row(
        modifier
            .fillMaxWidth()
            .heightIn(min = 52.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // Both sides hold the same width, so the title stays in the middle with or without buttons.
        Box(Modifier.size(48.dp)) { onBack?.let { CircleButton(backIcon, backLabel, it) } }
        Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = SType.headerTitle, color = c.fg, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
            subtitle?.let { Text(it, style = SType.small, color = subtitleColor, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center) }
        }
        Box(Modifier.defaultMinSize(minWidth = 48.dp), contentAlignment = Alignment.CenterEnd) { trailing?.invoke() }
    }
}

/**
 * The bar over one step of several: back, what is being done and which step
 * this is, with a rail under it that fills as the steps go by.
 */
@Composable
fun StepBar(
    total: Int,
    current: Int,
    label: String,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    title: String? = null,
) {
    val c = Saarthi.colors
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(18.dp)) {
        ScreenBar(title ?: label, onBack, subtitle = label.takeIf { title != null })
        Row(
            Modifier
                .fillMaxWidth()
                .semantics { contentDescription = label },
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            for (index in 1..total) {
                Segment(
                    filled = index <= current,
                    animate = index == current,
                    track = c.track,
                    modifier = Modifier.weight(1f),
                    key = current,
                )
            }
        }
    }
}

@Composable
private fun Segment(filled: Boolean, animate: Boolean, track: Color, modifier: Modifier, key: Int) {
    val reduced = LocalReducedMotion.current
    val grow = remember(key) { Animatable(if (animate && !reduced) 0f else 1f) }
    LaunchedEffect(key) {
        if (animate && !reduced) grow.animateTo(1f, tween(700, 120, Ease.out))
    }
    Box(
        modifier
            .height(8.dp)
            .clip(CircleShape)
            .background(track),
    ) {
        if (filled) {
            Box(
                Modifier
                    .matchParentSize()
                    .graphicsLayer {
                        scaleX = grow.value
                        transformOrigin = androidx.compose.ui.graphics.TransformOrigin(0f, 0.5f)
                    }
                    .actionFill(),
            )
        }
    }
}

/**
 * The header the start-of-shift screens and every home carry: a quiet line, a
 * title, and whatever round buttons belong on the right.
 */
@Composable
fun StepHeader(
    eyebrow: String,
    title: String,
    modifier: Modifier = Modifier,
    eyebrowColor: Color = Saarthi.colors.muted,
    titleColor: Color = Saarthi.colors.fg,
    trailing: (@Composable RowScope.() -> Unit)? = null,
) {
    Row(
        modifier
            .fillMaxWidth()
            .heightIn(min = 56.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Eyebrow(eyebrow, Modifier.rise(), color = eyebrowColor, maxLines = 1)
            // A long title (a festival greeting beside three buttons) takes two smaller lines rather than losing its end.
            var long by remember(title) { mutableStateOf(false) }
            Text(
                title,
                style = if (long) SType.rowTitle.copy(lineHeight = 19.sp) else SType.homeTitle,
                color = titleColor,
                maxLines = if (long) 2 else 1,
                overflow = TextOverflow.Ellipsis,
                onTextLayout = { if (!long && it.hasVisualOverflow) long = true },
                modifier = Modifier.rise(stagger(1)),
            )
        }
        trailing?.invoke(this)
    }
}

/**
 * A full-screen step: the page, room for the status bar, 22 either side.
 *
 * [scroll] for steps whose content can outgrow a small phone; the button at the
 * foot of a fixed step sits at the bottom of the screen instead.
 */
@Composable
fun StepScreen(
    modifier: Modifier = Modifier,
    background: Color = Saarthi.colors.canvas,
    padding: PaddingValues = PaddingValues(start = 22.dp, end = 22.dp, top = 12.dp, bottom = 24.dp),
    scroll: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        modifier
            .fillMaxSize()
            .then(if (background == Saarthi.colors.canvas) Modifier.page() else Modifier.background(background))
            .windowInsetsPadding(WindowInsets.statusBars)
            .windowInsetsPadding(WindowInsets.navigationBars)
            // The keyboard pushes the step up, so the button at its foot stays reachable.
            .imePadding()
            .then(if (scroll) Modifier.verticalScroll(rememberScrollState()) else Modifier)
            .padding(padding),
        content = content,
    )
}

/** A blank the height of the status bar, for screens that draw under it. */
@Composable
fun StatusBarSpace() = Box(Modifier.windowInsetsTopHeight(WindowInsets.statusBars))

/**
 * A sheet that rises over a scrim.
 *
 * Tapping the scrim closes it, as a driver reaching past a panel to get back to
 * the map expects; Back does the same, and leaves the screen underneath alone.
 * Content that must stay dark whatever the theme (anything over the map) passes
 * its own [background].
 */
@Composable
fun BottomSheet(
    visible: Boolean,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    background: Color = Saarthi.colors.card,
    grabber: Color = Saarthi.colors.borderStrong,
    top: Dp? = null,
    padding: PaddingValues = PaddingValues(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 26.dp),
    scrim: Color = Color(0x8C09090B),
    content: @Composable ColumnScope.() -> Unit,
) {
    val c = Saarthi.colors
    val sheet = remember(c) { Brush.linearGradient(listOf(c.sheetTop, c.sheetEnd)) }
    BackHandler(enabled = visible, onBack = onDismiss)
    Box(Modifier.fillMaxSize()) {
        AnimatedVisibility(
            visible = visible,
            enter = fadeIn(tween(350)),
            exit = fadeOut(tween(250)),
        ) {
            Box(
                Modifier
                    .fillMaxSize()
                    .background(scrim)
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                        onClick = onDismiss,
                    ),
            )
        }
        AnimatedVisibility(
            visible = visible,
            enter = slideInVertically(tween(550, easing = Ease.out)) { it },
            exit = slideOutVertically(tween(300, easing = Ease.standard)) { it },
            modifier = Modifier.align(Alignment.BottomCenter),
        ) {
            Column(
                modifier
                    .fillMaxWidth()
                    .then(if (top != null) Modifier.padding(top = top) else Modifier)
                    .clip(RoundedCornerShape(topStart = 34.dp, topEnd = 34.dp))
                    .then(if (background == c.card) Modifier.background(sheet) else Modifier.background(background))
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                        onClick = {},
                    )
                    // The keyboard lifts the sheet, so the field being typed in and its button stay in view.
                    .windowInsetsPadding(WindowInsets.navigationBars.union(WindowInsets.ime))
                    .padding(padding),
            ) {
                Box(
                    Modifier
                        .align(Alignment.CenterHorizontally)
                        .padding(bottom = 16.dp)
                        .width(48.dp)
                        .height(5.dp)
                        .clip(CircleShape)
                        .background(grabber),
                )
                content()
            }
        }
    }
}

/** A square gap, for the few places spacing is not a column's `spacedBy`. */
@Composable
fun Gap(size: Dp) = Box(Modifier.size(size))
