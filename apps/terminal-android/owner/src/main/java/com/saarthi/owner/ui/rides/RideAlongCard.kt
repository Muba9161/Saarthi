package com.saarthi.owner.ui.rides

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.saarthi.design.IconWell
import com.saarthi.design.LineIcon
import com.saarthi.design.Lucide
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.card
import com.saarthi.design.pressable
import com.saarthi.owner.R
import com.saarthi.owner.ui.shell.LocalAppDoors

/**
 * Riding in somebody else's vehicle: let family follow, or, while a ride is
 * being shared, the way back to it. Nothing for an account the server does not
 * let ride along.
 */
@Composable
fun RideAlongCard(modifier: Modifier = Modifier) {
    val doors = LocalAppDoors.current
    val open = doors.rideAlong ?: return
    val c = Saarthi.colors
    val on = doors.sharingRide
    val title = stringResource(if (on) R.string.rides_along_on else R.string.rides_along_title)
    Row(
        modifier
            .fillMaxWidth()
            .card(radius = 26.dp)
            .pressable(scale = 0.98f, label = title, onClick = open)
            .padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        IconWell(
            Lucide.route,
            well = if (on) c.successSoft else c.primarySoft,
            ink = if (on) c.success else c.primary,
            size = 44.dp,
            radius = 14.dp,
        )
        Column(Modifier.weight(1f)) {
            Text(title, style = SType.bodyStrong, color = c.fg)
            Text(
                stringResource(if (on) R.string.rides_along_on_detail else R.string.rides_along_detail),
                style = SType.caption,
                color = c.muted,
            )
        }
        LineIcon(Lucide.chevronRight, size = 16.dp, color = c.subtle)
    }
}
