package com.saarthi.owner.ui.common

import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment

/**
 * Where a portrait role photo is cropped from when it fills a wide card: near
 * its top, where the people's faces are, not its middle, which shows chests.
 */
val FacesAlignment: Alignment = BiasAlignment(horizontalBias = 0f, verticalBias = -0.8f)
