package com.saarthi.driver.ui.auth

import androidx.annotation.DrawableRes
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.saarthi.design.Ease
import com.saarthi.design.R as DesignR
import com.saarthi.design.Saarthi
import kotlin.math.abs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

/**
 * How one vehicle stands on the first screen: larger than the screen and half
 * out of it at the back, so it is its face that fills the picture.
 *
 * [width] and [ground] (where its wheels stand) are shares of the screen's
 * height; [gap] is what is left between its front and the edge it faces.
 */
private class Pose(@DrawableRes val picture: Int, val width: Float, val facesLeft: Boolean, val gap: Dp, val ground: Float)

/** Those facing right first, then those facing left, so the row changes direction only twice a round. */
private val POSES = listOf(
    Pose(DesignR.drawable.vehicle_bus, width = 0.83f, facesLeft = false, gap = 62.dp, ground = 0.683f),
    Pose(DesignR.drawable.vehicle_van, width = 0.72f, facesLeft = false, gap = 22.dp, ground = 0.625f),
    Pose(DesignR.drawable.vehicle_taxi, width = 0.70f, facesLeft = false, gap = 14.dp, ground = 0.575f),
    Pose(DesignR.drawable.vehicle_car, width = 0.68f, facesLeft = true, gap = 16.dp, ground = 0.57f),
    Pose(DesignR.drawable.vehicle_auto, width = 0.50f, facesLeft = true, gap = 18.dp, ground = 0.60f),
    Pose(DesignR.drawable.vehicle_scooter, width = 0.53f, facesLeft = true, gap = 18.dp, ground = 0.56f),
    Pose(DesignR.drawable.vehicle_bike, width = 0.54f, facesLeft = true, gap = 14.dp, ground = 0.56f),
    Pose(DesignR.drawable.vehicle_truck, width = 0.80f, facesLeft = true, gap = 20.dp, ground = 0.655f),
)

/** How long each vehicle stays before the next drives in. */
private const val SHOWN_FOR_MS = 3_200L

private const val LEFT = -1
private const val RIGHT = 1

/** Which vehicle the first screen is on. It moves on by itself, or by a finger. */
@Stable
internal class VehicleSlides(start: Int = 0) {
    var index by mutableIntStateOf(start)
        private set

    /** The way a finger pushed, [LEFT] or [RIGHT]; 0 when the row moved on by itself. */
    var pushed = 0
        private set

    fun next() {
        pushed = 0
        index = (index + 1).mod(POSES.size)
    }

    fun push(direction: Int) {
        pushed = direction
        index = (index - direction).mod(POSES.size)
    }
}

@Composable
internal fun rememberVehicleSlides(): VehicleSlides =
    rememberSaveable(saver = Saver({ it.index }, { VehicleSlides(it) })) { VehicleSlides() }

/** A sideways swipe anywhere on the screen brings the next vehicle, or the one before. */
internal fun Modifier.swipes(slides: VehicleSlides): Modifier = pointerInput(slides) {
    var moved = 0f
    detectHorizontalDragGestures(
        onDragStart = { moved = 0f },
        onDragEnd = { if (abs(moved) > 40.dp.toPx()) slides.push(if (moved < 0) LEFT else RIGHT) },
    ) { change, amount ->
        change.consume()
        moved += amount
    }
}

/** A vehicle with its picture already decoded, and the way it drives in. */
private class Shown(val index: Int, val image: ImageBitmap, val direction: Int)

/**
 * Every kind of vehicle Vahak is for, driving in one after another the way it
 * faces. With animations off nothing moves by itself; a swipe still changes it.
 *
 * Each picture is decoded off the main thread before it is needed, so a slow
 * phone never stalls in the middle of the move. [drop] lowers them all, to make
 * room for a festival's garland.
 */
@Composable
internal fun DrivingVehicles(slides: VehicleSlides, tall: Dp, drop: Dp, modifier: Modifier = Modifier) {
    val resources = LocalContext.current.resources
    val still = Saarthi.reducedMotion
    var shown by remember {
        mutableStateOf(Shown(slides.index, ImageBitmap.imageResource(resources, POSES[slides.index].picture), RIGHT))
    }
    LaunchedEffect(slides.index) {
        val index = slides.index
        if (shown.index != index) {
            val pose = POSES[index]
            val direction = if (slides.pushed != 0) slides.pushed else if (pose.facesLeft) LEFT else RIGHT
            shown = Shown(index, withContext(Dispatchers.Default) { ImageBitmap.imageResource(resources, pose.picture) }, direction)
        }
        if (still) return@LaunchedEffect
        delay(SHOWN_FOR_MS)
        slides.next()
    }

    AnimatedContent(
        targetState = shown,
        modifier = modifier,
        transitionSpec = {
            val way = targetState.direction
            if (still) {
                ContentTransform(EnterTransition.None, ExitTransition.None, sizeTransform = null)
            } else {
                // No size transform: it would clip a vehicle to the screen while it is still outside it.
                ContentTransform(
                    targetContentEnter = slideInHorizontally(tween(750, easing = Ease.out)) { -way * it * 3 / 4 } + fadeIn(tween(420)),
                    initialContentExit = slideOutHorizontally(tween(420, easing = Ease.out)) { way * it / 3 } + fadeOut(tween(260)),
                    sizeTransform = null,
                )
            }
        },
        contentKey = { it.index },
        label = "welcome-vehicle",
    ) { now -> Vehicle(POSES[now.index], now.image, tall, drop) }
}

@Composable
private fun Vehicle(pose: Pose, image: ImageBitmap, tall: Dp, drop: Dp) {
    val width = tall * pose.width
    val height = width * (image.height.toFloat() / image.width)
    val front = if (pose.facesLeft) Alignment.TopStart else Alignment.TopEnd
    Box(Modifier.fillMaxSize()) {
        Image(
            image,
            contentDescription = null,
            contentScale = ContentScale.FillBounds,
            modifier = Modifier
                .align(front)
                .wrapContentSize(front, unbounded = true)
                .offset(x = if (pose.facesLeft) pose.gap else -pose.gap, y = tall * pose.ground - height + drop)
                .requiredSize(width, height),
        )
    }
}

/** Where the row is, as a line of dots. Decoration: the words below already name every vehicle. */
@Composable
internal fun SlideDots(slides: VehicleSlides, modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        POSES.indices.forEach { index ->
            val on = index == slides.index
            val wide by animateDpAsState(if (on) 22.dp else 6.dp, tween(if (Saarthi.reducedMotion) 0 else 350, easing = Ease.out), label = "dot")
            Box(Modifier.size(wide, 6.dp).clip(CircleShape).background(if (on) c.primary else c.fg.copy(alpha = 0.26f)))
        }
    }
}
