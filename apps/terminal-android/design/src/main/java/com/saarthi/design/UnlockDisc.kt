package com.saarthi.design

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** The fingerprint on its glowing orange disc: the one thing to press on a locked Vahak. */
@Composable
fun UnlockDisc(label: String, onClick: () -> Unit, modifier: Modifier = Modifier, size: Dp = 170.dp) {
    val glow = Saarthi.colors.primary
    Box(
        modifier
            .size(size)
            .drawWithCache {
                val unit = this.size.minDimension / DISC_BOX
                val disc = PathParser().parsePathString(DISC).toPath()
                val ring = PathParser().parsePathString(RING).toPath()
                val fill = Brush.linearGradient(listOf(Color(0xFFFF9A5C), Color(0xFFB53200)), Offset(24f, 26f), Offset(180f, 175f))
                val reach = this.size.minDimension * 0.65f
                val halo = Brush.radialGradient(0f to glow.copy(alpha = 0.33f), 0.68f to glow.copy(alpha = 0f), radius = reach)
                onDrawBehind {
                    drawCircle(halo, radius = reach)
                    scale(unit, pivot = Offset.Zero) {
                        drawPath(ring, glow.copy(alpha = 0.5f), style = Stroke(2f))
                        drawPath(disc, fill)
                    }
                }
            }
            .pressable(label = label, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        LineIcon(Lucide.fingerprint, size = size * 0.42f, color = Color.White, stroke = 1.5f)
    }
}

/** The square both outlines are drawn in. */
private const val DISC_BOX = 200f
private const val RING = "M103 12C146 8 186 42 189 86C192 131 160 184 109 189C60 194 15 158 12 109C9 63 56 16 103 12Z"
private const val DISC = "M99 26C138 22 172 50 176 91C180 130 148 172 104 175C62 178 28 146 26 106C24 66 60 30 99 26Z"
