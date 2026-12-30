package com.saarthi.design

import android.app.Activity
import android.view.Window
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.text.selection.LocalTextSelectionColors
import androidx.compose.foundation.text.selection.TextSelectionColors
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat
import java.util.WeakHashMap

/** Whether the person has asked for less movement: their phone's own switch, or the app's. */
val LocalReducedMotion = staticCompositionLocalOf { false }

/** Follow the phone, or always light, or always dark. */
enum class Appearance { PHONE, LIGHT, DARK }

val LocalPalette = staticCompositionLocalOf { LightPalette }

/** The design's tokens, reachable from any composable as `Saarthi.colors`. */
object Saarthi {
    val colors: SaarthiPalette
        @Composable @ReadOnlyComposable get() = LocalPalette.current

    /** Whether the person has asked for less movement. */
    val reducedMotion: Boolean
        @Composable @ReadOnlyComposable get() = LocalReducedMotion.current
}

/**
 * The one theme every side of Vahak wears.
 *
 * Material is still provided underneath, dressed in the same colours, for the
 * handful of platform pieces that read it — text selection handles, the
 * keyboard's cursor — so nothing in the app draws in Material's purple.
 */
@Composable
fun SaarthiTheme(
    appearance: Appearance,
    reducedMotion: Boolean,
    content: @Composable () -> Unit,
) {
    val dark = when (appearance) {
        Appearance.PHONE -> isSystemInDarkTheme()
        Appearance.LIGHT -> false
        Appearance.DARK -> true
    }
    val palette = if (dark) DarkPalette else LightPalette

    val scheme = if (dark) {
        darkColorScheme(
            primary = palette.primary,
            onPrimary = palette.onPrimary,
            background = palette.canvas,
            surface = palette.card,
            onBackground = palette.fg,
            onSurface = palette.fg,
            error = palette.danger,
        )
    } else {
        lightColorScheme(
            primary = palette.primary,
            onPrimary = palette.onPrimary,
            background = palette.canvas,
            surface = palette.card,
            onBackground = palette.fg,
            onSurface = palette.fg,
            error = palette.danger,
        )
    }

    MaterialTheme(colorScheme = scheme) {
        CompositionLocalProvider(
            LocalPalette provides palette,
            LocalMapInk provides if (dark) DarkMapInk else LightMapInk,
            LocalReducedMotion provides reducedMotion,
            LocalTextSelectionColors provides TextSelectionColors(
                handleColor = palette.primary,
                backgroundColor = palette.glowStrong,
            ),
        ) {
            SystemBars(lightContent = dark)
            content()
        }
    }
}

/**
 * A part of the app that is dark whatever the appearance setting says — the
 * SOS confirmation and the assistant, as the design paints them.
 */
@Composable
fun AlwaysDark(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalPalette provides DarkPalette, LocalMapInk provides DarkMapInk) {
        SystemBars(lightContent = true)
        content()
    }
}

/**
 * Which colour the status and navigation bar icons are drawn in.
 *
 * A screen that is always dark regardless of theme — the live map, the SOS
 * confirmation, the welcome carousel — calls this with `lightContent = true`
 * so the clock stays readable; everything else inherits the theme's choice.
 * The newest screen on show decides, and a screen that leaves takes only its own
 * wish with it. Putting back what was there before instead would, when two
 * screens fade into each other, hand on the colour of the one already gone.
 */
@Composable
fun SystemBars(lightContent: Boolean) {
    val view = LocalView.current
    if (view.isInEditMode) return
    val window = (view.context as? Activity)?.window ?: return
    val wish = remember { BarWish(lightContent) }
    DisposableEffect(window) {
        val wishes = barWishes.getOrPut(window) { mutableListOf() }
        wishes += wish
        onDispose {
            wishes -= wish
            window.paintBars()
        }
    }
    SideEffect {
        wish.lightContent = lightContent
        window.paintBars()
    }
}

/** What one screen on show has asked of the system bars. */
private class BarWish(var lightContent: Boolean)

/** The wishes of the screens on show, newest last. Touched on the main thread only. */
private val barWishes = WeakHashMap<Window, MutableList<BarWish>>()

private fun Window.paintBars() {
    val wish = barWishes[this]?.lastOrNull() ?: return
    WindowCompat.getInsetsController(this, decorView).apply {
        isAppearanceLightStatusBars = !wish.lightContent
        isAppearanceLightNavigationBars = !wish.lightContent
    }
}
