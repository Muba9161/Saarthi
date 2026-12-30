package com.saarthi.design

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * One place the bar goes to. Its [label] is spoken by a screen reader; the bar
 * itself shows the icon alone, with [count] on it when something is waiting.
 */
@Immutable
class BarItem(val icon: String, val label: String, val count: Int = 0)

/** The round button standing proud of the bar's middle: "add" for an owner, the microphone for a driver. */
@Immutable
class BarAction(val icon: String, val label: String, val onClick: () -> Unit)

private val RowHeight = 60.dp
private val AboveIcons = 20.dp
private val BelowIcons = 8.dp
private val ActionSize = 60.dp

/** How far [BarAction] stands above the bar's edge. */
private val ActionRise = 28.dp

/** What a scrolling tab leaves clear at its foot. */
@Composable
fun tabBarClearance(): Dp =
    WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding() + RowHeight + AboveIcons + BelowIcons + ActionRise + 14.dp

/**
 * The bar across the foot of every home, the same for a driver and an owner:
 * up to four places, the chosen one glowing, around one raised button.
 *
 * [active] is the place on screen, or null while something the bar does not
 * list (an account page) is.
 */
@Composable
fun SaarthiTabBar(
    items: List<BarItem>,
    active: Int?,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier,
    action: BarAction? = null,
) {
    val c = Saarthi.colors
    val shape = RoundedCornerShape(topStart = 34.dp, topEnd = 34.dp)
    val ground = remember(c) { Brush.verticalGradient(listOf(c.barTop, c.barEnd)) }
    val left = (items.size + 1) / 2
    Box(modifier.fillMaxWidth()) {
        Row(
            Modifier
                .padding(top = ActionRise)
                .fillMaxWidth()
                .shadow(18.dp, shape, spotColor = c.shadow, ambientColor = Color.Black)
                .clip(shape)
                .background(ground)
                .then(if (c.dark) Modifier else Modifier.border(1.dp, c.ring, shape))
                .windowInsetsPadding(WindowInsets.navigationBars)
                .padding(start = 20.dp, end = 20.dp, top = AboveIcons, bottom = BelowIcons),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            items.forEachIndexed { index, item ->
                if (action != null && index == left) Spacer(Modifier.width(ActionSize))
                Place(item, on = index == active) { onSelect(index) }
            }
        }
        action?.let {
            Box(
                Modifier
                    .align(Alignment.TopCenter)
                    .size(ActionSize)
                    .raised()
                    .pressable(scale = 0.92f, label = it.label, onClick = it.onClick),
                contentAlignment = Alignment.Center,
            ) {
                LineIcon(it.icon, size = 25.dp, color = c.primary, description = it.label)
            }
        }
    }
}

@Composable
private fun RowScope.Place(item: BarItem, on: Boolean, onClick: () -> Unit) {
    val c = Saarthi.colors
    val reduced = Saarthi.reducedMotion
    val ink by animateColorAsState(if (on) c.primary else c.barInk, tween(300), label = "place-ink")
    val pop = remember { Animatable(1f) }
    LaunchedEffect(on) {
        if (on && !reduced) {
            pop.snapTo(0.7f)
            pop.animateTo(1f, tween(500, easing = Ease.pop))
        }
    }
    Box(
        Modifier
            .weight(1f)
            .height(RowHeight)
            .clip(CircleShape)
            .semantics { selected = on }
            .pressable(role = Role.Tab, scale = 1f, label = item.label, onClick = onClick)
            .drawBehind {
                if (!on) return@drawBehind
                val reach = 30.dp.toPx()
                drawCircle(
                    Brush.radialGradient(listOf(c.glowStrong, c.glowStrong.copy(alpha = 0f)), radius = reach),
                    radius = reach,
                )
            },
        contentAlignment = Alignment.Center,
    ) {
        if (item.count > 0) Box(Modifier.size(46.dp)) { UnreadCount(item.count) }
        LineIcon(
            item.icon,
            size = 25.dp,
            color = ink,
            stroke = 1.8f,
            description = item.label,
            modifier = Modifier.graphicsLayer {
                scaleX = pop.value
                scaleY = pop.value
            },
        )
    }
}
