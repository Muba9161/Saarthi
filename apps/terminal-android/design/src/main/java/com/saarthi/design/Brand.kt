package com.saarthi.design

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.saarthi.design.R

/**
 * The ground of a hero card: graphite, with an ember glowing in its lower right.
 *
 * It is the one surface that stays dark in the light theme too, because a
 * vehicle's picture and white figures are drawn on it.
 */
fun Modifier.brandGradient(shape: Shape = RectangleShape): Modifier =
    this
        .clip(shape)
        .drawWithCache {
            val ground = angled(size, 120.0, 0f to Brand.nightBright, 1f to Brand.night)
            val warm = Offset(size.width * 0.92f, size.height * 0.88f)
            val reach = maxOf(size.width * 0.62f, size.height * 0.75f)
            val glow = Brush.radialGradient(
                0f to Brand.ember,
                0.45f to Brand.ember.copy(alpha = 0.55f),
                1f to Brand.ember.copy(alpha = 0f),
                center = warm,
                radius = reach,
            )
            onDrawBehind {
                drawRect(ground)
                drawRect(glow)
            }
        }
        .border(1.dp, Color.White.copy(alpha = 0.07f), shape)

/** The mark alone, on the white tile it is always shown on: the splash, sign-in, the lock. */
@Composable
fun BrandMark(width: Dp = 56.dp, modifier: Modifier = Modifier) {
    Box(
        modifier
            .size(width = width, height = width * 0.77f)
            .clip(RoundedCornerShape(width * 0.24f))
            .background(Color.White),
        contentAlignment = Alignment.Center,
    ) {
        Image(
            painter = painterResource(R.drawable.brand_mark),
            contentDescription = AppName.FULL,
            contentScale = ContentScale.Fit,
            modifier = Modifier.width(width * 0.82f),
        )
    }
}

/**
 * The VorldX Saarthi logo — mark, wordmark and strapline — as every header,
 * sheet and screen in the app shows it.
 *
 * Sized by height, as `height: 100%; width: auto` does: the logo's own
 * proportions decide the width, so it never stretches across a row. On a dark
 * ground it sits on a snug white tile — the navy wordmark disappears into
 * near-black otherwise — and on a light ground it stands on its own.
 */
@Composable
fun BrandLockup(
    height: Dp = 52.dp,
    plated: Boolean = Saarthi.colors.dark,
    modifier: Modifier = Modifier,
) {
    val pad = if (plated) height * 0.08f else 0.dp
    val width = (height - pad * 2) * LOCKUP_RATIO + pad * 2
    Box(
        modifier
            .size(width = width, height = height)
            .clip(RoundedCornerShape(height * 0.22f))
            .background(if (plated) Color.White else Color.Transparent)
            .padding(pad),
        contentAlignment = Alignment.Center,
    ) {
        Image(
            painter = painterResource(R.drawable.brand_lockup),
            contentDescription = "VorldX Saarthi",
            contentScale = ContentScale.Fit,
            modifier = Modifier.fillMaxSize(),
        )
    }
}

/** The full logo's own proportions: 900 × 813. */
private const val LOCKUP_RATIO = 900f / 813f

/**
 * What this app is called, and whose it is.
 *
 * Vahak is the app, for everybody who runs, drives or books a vehicle;
 * VorldX Saarthi is the family it belongs to. The QR on a vehicle stays a
 * "Saarthi code" and the voice assistant stays "Saarthi", because those belong
 * to the family.
 */
object AppName {
    const val APP = "Vahak"
    const val FULL = "VorldX Vahak"
    const val BY = "A VorldX Saarthi product"
}

/** Two letters for a person, from their name — "Ravi Kumar" is RK. */
fun initialsOf(name: String): String {
    val parts = name.trim().split(Regex("\\s+")).filter { it.isNotBlank() }
    return when {
        parts.isEmpty() -> "S"
        parts.size == 1 -> parts[0].take(1).uppercase()
        else -> (parts.first().take(1) + parts.last().take(1)).uppercase()
    }
}

/**
 * A person: their [photo] when there is one, and their initials until then.
 *
 * The initials show until the photo has loaded, so the circle never flashes
 * empty, and they are what remains when there is no photo at all.
 */
@Composable
fun Avatar(
    name: String,
    size: Dp,
    modifier: Modifier = Modifier,
    fontSize: TextUnit = (size.value * 0.34f).sp,
    background: Color = Color.White,
    ink: Color = Brand.night,
    brand: Boolean = false,
    photo: ImageBitmap? = null,
) {
    Box(
        modifier
            .size(size)
            .then(
                if (brand) Modifier.brandGradient(CircleShape)
                else Modifier.clip(CircleShape).background(background),
            ),
        contentAlignment = Alignment.Center,
    ) {
        if (photo != null) {
            Image(
                photo,
                contentDescription = name.ifBlank { null },
                contentScale = ContentScale.Crop,
                modifier = Modifier.matchParentSize().clip(CircleShape),
            )
        } else {
            Text(
                initialsOf(name),
                style = SType.bodyStrong.copy(fontSize = fontSize, fontWeight = FontWeight.Bold),
                color = if (brand) Color.White else ink,
            )
        }
    }
}

/**
 * Soft colour drifting behind a brand panel — the design's `.aurora` blobs.
 *
 * Radial fades rather than blurred shapes: a Gaussian blur on a phone GPU for
 * a decoration is a battery cost with nothing to show for it, and a soft-edged
 * gradient reads the same.
 */
@Composable
fun BoxScope.Aurora() {
    val drift by rememberLoop(9_000, Ease.standard, reverse = true, rest = 0f, label = "aurora")
    Canvas(Modifier.matchParentSize()) {
        val warm = Offset(-60.dp.toPx() + 110.dp.toPx(), -40.dp.toPx() + 110.dp.toPx())
        val moveWarm = Offset(60.dp.toPx() * drift, 40.dp.toPx() * drift)
        drawCircle(
            Brush.radialGradient(
                listOf(Color(0x59FF9A6B), Color(0x00FF9A6B)),
                center = warm + moveWarm,
                radius = 130.dp.toPx() * (1f + 0.15f * drift),
            ),
            radius = 130.dp.toPx() * (1f + 0.15f * drift),
            center = warm + moveWarm,
        )
        val orange = Offset(size.width - 50.dp.toPx(), size.height - 40.dp.toPx())
        val moveOrange = Offset(-50.dp.toPx() * drift, -30.dp.toPx() * drift)
        drawCircle(
            Brush.radialGradient(
                listOf(Color(0x73FF5A1F), Color(0x00FF5A1F)),
                center = orange + moveOrange,
                radius = 110.dp.toPx() * (1f + 0.1f * drift),
            ),
            radius = 110.dp.toPx() * (1f + 0.1f * drift),
            center = orange + moveOrange,
        )
    }
}

/**
 * The spinning brand ring around the logo — "Signing you in…", "Restoring…".
 *
 * A conic sweep from transparent through saffron, white and green, masked to a
 * ring and turned once every 1.1 s.
 */
@Composable
fun BrandSpinner(size: Dp = 136.dp, modifier: Modifier = Modifier) {
    val turn by rememberLoop(1_100, label = "brand-spin", rest = 0f)
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val ring = 6.dp.toPx()
            rotate(turn * 360f) {
                drawCircle(
                    brush = Brush.sweepGradient(
                        0f to Brand.saffron.copy(alpha = 0f),
                        (150f / 360f) to Brand.saffron,
                        (245f / 360f) to Color.White,
                        (320f / 360f) to Brand.green,
                        1f to Brand.green.copy(alpha = 0f),
                    ),
                    radius = (this.size.minDimension - ring) / 2f,
                    style = Stroke(ring),
                )
            }
        }
        Box(
            Modifier
                .padding(14.dp * (size / 136.dp))
                .fillMaxSize()
                .clip(CircleShape)
                .background(Color.White),
            contentAlignment = Alignment.Center,
        ) {
            // 74 of the 108 inside the ring keeps the logo's corners clear of the circle.
            Image(
                painter = painterResource(R.drawable.brand_lockup),
                contentDescription = null,
                contentScale = ContentScale.Fit,
                modifier = Modifier
                    .size(width = 74.dp * (size / 136.dp), height = 74.dp * (size / 136.dp) / LOCKUP_RATIO),
            )
        }
    }
}

/** Draw a tick that writes itself, as the design's `.draw` checks do. */
fun DrawScope.drawTick(progress: Float, color: Color, strokeWidth: Float, box: Float = size.minDimension) {
    val unit = box / 24f
    val origin = Offset((size.width - box) / 2f, (size.height - box) / 2f)
    translate(origin.x, origin.y) {
        val a = Offset(20f * unit, 6f * unit)
        val b = Offset(9f * unit, 17f * unit)
        val c = Offset(4f * unit, 12f * unit)
        val first = (c - b).getDistance()
        val second = (b - a).getDistance()
        val total = first + second
        val drawn = total * progress.coerceIn(0f, 1f)
        // The tick is drawn short arm first, the way a hand writes it.
        val firstDrawn = drawn.coerceAtMost(first)
        if (firstDrawn > 0f) {
            drawLine(color, c, c + (b - c) * (firstDrawn / first), strokeWidth, StrokeCap.Round)
        }
        val secondDrawn = (drawn - first).coerceAtLeast(0f)
        if (secondDrawn > 0f) {
            drawLine(color, b, b + (a - b) * (secondDrawn / second), strokeWidth, StrokeCap.Round)
        }
    }
}
