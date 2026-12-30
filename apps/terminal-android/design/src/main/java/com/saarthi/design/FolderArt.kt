package com.saarthi.design

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.unit.dp

/** Paper is white in the light look and the dark one, as it is in the hand. */
private val Paper = Color(0xFFF4F3F1)

/** A folder with a sheet of paper in it, drawn rather than stamped, so it takes the folder's colour. */
@Composable
fun FolderArt(colour: Color, modifier: Modifier = Modifier) {
    Canvas(modifier.size(width = 46.dp, height = 36.dp)) {
        val w = size.width
        val h = size.height
        val radius = CornerRadius(5.dp.toPx())
        val back = lerp(colour, Color.Black, 0.35f)
        // The back with its tab, a sheet standing out of it, and the front.
        drawRoundRect(back, topLeft = Offset.Zero, size = Size(w * 0.46f, h * 0.5f), cornerRadius = radius)
        drawRoundRect(back, topLeft = Offset(0f, h * 0.14f), size = Size(w, h * 0.86f), cornerRadius = radius)
        drawRoundRect(Paper, topLeft = Offset(w * 0.12f, h * 0.22f), size = Size(w * 0.76f, h * 0.5f), cornerRadius = CornerRadius(3.dp.toPx()))
        drawRoundRect(colour, topLeft = Offset(0f, h * 0.36f), size = Size(w, h * 0.64f), cornerRadius = radius)
    }
}
