package com.saarthi.design.splash

import androidx.compose.animation.ContentTransform
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.ui.unit.IntOffset

/**
 * How the splash leaves: it lifts off the top while the first screen rises
 * underneath it, as on Vahak's website. Under reduced motion one gives way to
 * the other where it stands.
 */
fun splashLift(reducedMotion: Boolean): ContentTransform {
    if (reducedMotion) return fadeIn(tween(200)) togetherWith fadeOut(tween(200))
    val lift = tween<IntOffset>(750, easing = LiftEase)
    return slideInVertically(lift) { it } togetherWith slideOutVertically(lift) { -it }
}

private val LiftEase = CubicBezierEasing(0.76f, 0f, 0.24f, 1f)
