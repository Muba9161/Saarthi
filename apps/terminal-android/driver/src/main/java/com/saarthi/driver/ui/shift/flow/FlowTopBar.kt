package com.saarthi.driver.ui.shift.flow

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.saarthi.design.Lucide
import com.saarthi.design.ScreenBar
import com.saarthi.driver.R

/**
 * The bar across the top of the safety check and the fuel slip: the way out,
 * what this flow is, and the vehicle's plate under it.
 *
 * The slip steps back and the check closes, so the button on the left is
 * whichever of the two the caller passes. The plate is there because a driver with two vehicles on one shift should
 * never file a slip against the wrong one; it is left out rather than guessed
 * when the server has not named the vehicle.
 */
@Composable
internal fun FlowTopBar(
    title: String,
    plate: String?,
    modifier: Modifier = Modifier,
    onBack: (() -> Unit)? = null,
    onClose: (() -> Unit)? = null,
) {
    ScreenBar(
        title = title,
        subtitle = plate,
        onBack = onBack ?: onClose,
        backIcon = if (onBack == null) Lucide.close else Lucide.chevronLeft,
        backLabel = stringResource(if (onBack == null) R.string.action_close else R.string.action_back),
        modifier = modifier,
    )
}
