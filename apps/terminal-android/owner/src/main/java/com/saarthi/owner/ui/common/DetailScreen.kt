package com.saarthi.owner.ui.common

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.saarthi.design.Saarthi
import com.saarthi.design.ScreenBar
import com.saarthi.design.page
import com.saarthi.owner.ui.shell.LocalNavigator

/**
 * A screen opened over a tab: back, what it is in the middle, the content
 * scrolling beneath — and an optional action held at the foot, riding up with
 * the keyboard the way the sign-in steps do.
 *
 * Back closes it through the shell's navigator unless [onBack] says otherwise.
 */
@Composable
fun DetailScreen(
    eyebrow: String,
    title: String,
    modifier: Modifier = Modifier,
    onBack: (() -> Unit)? = null,
    eyebrowColor: androidx.compose.ui.graphics.Color = Saarthi.colors.muted,
    trailing: (@Composable RowScope.() -> Unit)? = null,
    spacing: Dp = 14.dp,
    footer: (@Composable ColumnScope.() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val c = Saarthi.colors
    val navigator = LocalNavigator.current
    val back = onBack ?: navigator::pop
    Column(
        modifier
            .fillMaxSize()
            .page()
            .windowInsetsPadding(WindowInsets.statusBars)
            .windowInsetsPadding(WindowInsets.navigationBars)
            .imePadding(),
    ) {
        ScreenBar(
            title,
            back,
            Modifier.padding(horizontal = 22.dp, vertical = 10.dp),
            subtitle = eyebrow.ifBlank { null },
            subtitleColor = eyebrowColor,
            trailing = trailing?.let { buttons ->
                { Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp), content = buttons) }
            },
        )
        Box(Modifier.weight(1f)) {
            Column(
                Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(start = 22.dp, end = 22.dp, top = 6.dp, bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(spacing),
                content = content,
            )
            // The content fades under the foot rather than ending on a hard line.
            if (footer != null) {
                Box(
                    Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .height(20.dp)
                        .background(Brush.verticalGradient(listOf(c.pageEnd.copy(alpha = 0f), c.pageEnd))),
                )
            }
        }
        if (footer != null) {
            Column(
                Modifier
                    .fillMaxWidth()
                    .background(c.pageEnd)
                    .padding(start = 22.dp, end = 22.dp, top = 6.dp, bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                content = footer,
            )
        }
    }
}
