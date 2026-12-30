package com.saarthi.design

import androidx.compose.foundation.layout.BoxScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.Dp

/**
 * A festival's garland, hanging from the status bar across the top of a screen.
 *
 * The side that knows the festival draws it; a screen only makes room, moving
 * what stands at its top down by [height].
 */
class Garland(val height: Dp, val draw: @Composable BoxScope.() -> Unit)
