package com.saarthi.design

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Height of a home header's own content, under the status bar. */
val HeaderContentHeight: Dp = 72.dp

/** Space between the header and the first thing in a tab, so the two never touch. */
private val HeaderGap: Dp = 4.dp

/** How far up from its foot the header fades into the page. */
private val HeaderFade: Dp = 8.dp

/** What a scrolling tab leaves clear at its top: the status bar, the header, a gap, and [above] when something hangs over it. */
@Composable
fun headerClearance(above: Dp = 0.dp): Dp =
    WindowInsets.statusBars.asPaddingValues().calculateTopPadding() + above + HeaderContentHeight + HeaderGap

/**
 * The header over every home and tab: who or where on the left, round buttons
 * on the right.
 *
 * It fades into the page below rather than ending in a line, so content
 * scrolling underneath slides away instead of being cut off. [band] is drawn
 * above the row, for a festival's garland.
 */
@Composable
fun HomeHeader(
    eyebrow: String,
    title: String,
    modifier: Modifier = Modifier,
    titleColor: Color = Saarthi.colors.fg,
    band: (@Composable () -> Unit)? = null,
    buttons: @Composable RowScope.() -> Unit,
) {
    val ground = Saarthi.colors.pageTop
    Column(
        modifier
            .fillMaxWidth()
            .drawBehind {
                // Solid to just under the title, however tall a garland makes the header.
                val solid = (size.height - HeaderFade.toPx()).coerceAtLeast(0f)
                drawRect(Brush.verticalGradient(listOf(ground, ground.copy(alpha = 0f)), startY = solid, endY = size.height))
            }
            .windowInsetsPadding(WindowInsets.statusBars),
    ) {
        band?.invoke()
        StepHeader(
            eyebrow = eyebrow,
            title = title,
            titleColor = titleColor,
            modifier = Modifier
                .height(HeaderContentHeight)
                .padding(horizontal = 22.dp),
            trailing = buttons,
        )
    }
}

/** The bell, with how many alerts are unread. [description] says both. */
@Composable
fun BellButton(unread: Int, description: String, onClick: () -> Unit) {
    CircleButton(Lucide.bell, description, onClick) {
        if (unread > 0) UnreadCount(unread)
    }
}

/** The person's own picture, which opens their account. */
@Composable
fun AccountButton(description: String, onClick: () -> Unit, avatar: @Composable () -> Unit) {
    Box(
        Modifier
            .clip(CircleShape)
            .pressable(scale = 0.94f, label = description, onClick = onClick),
    ) { avatar() }
}

/** The orange count on a round button, with a soft pulse so it is noticed. */
@Composable
fun UnreadCount(count: Int) {
    val c = Saarthi.colors
    val pulse by rememberLoop(1_100, Ease.standard, reverse = true, rest = 0f, label = "badge")
    Box(Modifier.fillMaxSize()) {
        Box(
            Modifier
                .align(Alignment.TopEnd)
                .offset(x = (-3).dp, y = 3.dp)
                .drawBehind {
                    val grow = 5.dp.toPx() * pulse
                    drawRoundRect(
                        c.action.copy(alpha = 0.5f * (1f - pulse)),
                        topLeft = Offset(-grow, -grow),
                        size = Size(size.width + grow * 2, size.height + grow * 2),
                        cornerRadius = CornerRadius(size.height),
                    )
                }
                .defaultMinSize(minWidth = 18.dp)
                .height(18.dp)
                .clip(CircleShape)
                .background(c.action)
                .padding(horizontal = 5.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                if (count > 9) "9+" else count.toString(),
                style = SType.microStrong.copy(fontWeight = FontWeight.Bold, fontSize = 12.sp),
                color = c.onAction,
            )
        }
    }
}
