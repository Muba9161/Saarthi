package com.saarthi.owner.ui.cameras

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.saarthi.owner.R
import com.saarthi.owner.data.SessionStore
import com.saarthi.owner.network.CamerasApi
import com.saarthi.owner.ui.design.Brand
import com.saarthi.owner.ui.design.Eyebrow
import com.saarthi.owner.ui.design.IconWell
import com.saarthi.owner.ui.design.LineIcon
import com.saarthi.owner.ui.design.Lucide
import com.saarthi.owner.ui.design.SType
import com.saarthi.owner.ui.design.Saarthi
import com.saarthi.owner.ui.design.SaarthiCard
import com.saarthi.owner.ui.design.StatusPill
import com.saarthi.owner.ui.design.pressable

/**
 * Whether this person is offered cameras at all: the server's own checks for
 * listing and for watching, mirrored, so nobody is shown a door that refuses them.
 */
fun SessionStore.Account.canWatchCameras(): Boolean =
    can(CamerasApi.CAN_WATCH) &&
        // A tracker's recorder, or the driver's phone on any paid plan.
        (hasFeature(CamerasApi.FEATURE_PHONE_CAMERA) ||
            (hasFeature(CamerasApi.FEATURE_HARDWARE) && hasFeature(CamerasApi.FEATURE_LIVE)))

/**
 * The cameras on a vehicle, each a way into its live view.
 *
 * The line under the title is always there, on purpose: a camera can point at a
 * driver, and the moment of opening one is when the owner should be reminded
 * that it is recorded, not in a settings page they never open.
 */
@Composable
fun CamerasCard(
    cameras: List<CamerasApi.Camera>,
    onOpen: (CamerasApi.Camera) -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = Saarthi.colors
    SaarthiCard(modifier = modifier.fillMaxWidth(), padding = PaddingValues(18.dp), spacing = 6.dp) {
        Row(
            Modifier.padding(bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            IconWell(Lucide.camera, well = c.primarySoft, ink = c.primary, size = 40.dp, radius = 12.dp, iconSize = 18.dp)
            Column(Modifier.weight(1f)) {
                Eyebrow(stringResource(R.string.cameras_title))
                Text(stringResource(R.string.camera_watch_recorded_short), style = SType.caption, color = c.muted)
            }
        }
        cameras.forEach { camera -> CameraRow(camera, onOpen) }
    }
}

@Composable
private fun CameraRow(camera: CamerasApi.Camera, onOpen: (CamerasApi.Camera) -> Unit) {
    val c = Saarthi.colors
    // A camera switched off from the dashboard cannot be watched; the server refuses it, so it is not offered.
    val watchable = camera.enabled
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .pressable(
                enabled = watchable,
                scale = 0.99f,
                label = stringResource(R.string.camera_open, camera.title),
            ) { onOpen(camera) }
            .padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(
            camera.title,
            style = SType.rowTitle,
            color = if (watchable) c.fg else c.muted,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
        )
        when {
            !camera.enabled -> StatusPill(stringResource(R.string.camera_status_disabled), background = c.sunken, ink = c.muted, dot = false)
            camera.live -> StatusPill(stringResource(R.string.camera_status_live), background = c.successBg, ink = c.success, live = true, dotColor = Brand.live)
            else -> StatusPill(stringResource(R.string.camera_status_off), background = c.sunken, ink = c.muted, dot = false)
        }
        if (watchable) LineIcon(Lucide.chevronRight, size = 18.dp, color = c.subtle)
    }
}
