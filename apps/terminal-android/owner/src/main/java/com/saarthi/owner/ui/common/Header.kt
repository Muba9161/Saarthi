package com.saarthi.owner.ui.common

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.saarthi.design.SType
import com.saarthi.design.headerClearance

/**
 * Room the shell keeps above the header on this tab, for something hung there
 * (the festival's garland on Home). Zero everywhere else.
 */
val LocalAboveHeader = compositionLocalOf { 0.dp }

/** What a scrolling tab leaves clear at its top: the header, and anything hung above it. */
@Composable
fun headerClearance(): Dp = headerClearance(above = LocalAboveHeader.current)

/** A registration as it is painted on the vehicle: yellow commercial plate, black mono letters. */
@Composable
fun PlateChip(registration: String, modifier: Modifier = Modifier, size: TextUnit = 13.sp) {
    Box(
        modifier
            .clip(RoundedCornerShape(6.dp))
            .background(Color(0xFFFACC15))
            .border(1.dp, Color(0x33000000), RoundedCornerShape(6.dp))
            .padding(horizontal = 8.dp, vertical = 3.dp),
    ) {
        Text(formatPlate(registration), style = SType.plate(size), color = Color(0xFF18181B), maxLines = 1, softWrap = false)
    }
}
