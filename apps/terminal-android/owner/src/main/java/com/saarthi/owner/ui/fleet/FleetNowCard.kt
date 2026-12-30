package com.saarthi.owner.ui.fleet

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.saarthi.design.HeroCard
import com.saarthi.design.vehiclePicture
import com.saarthi.owner.R

/**
 * "Fleet right now": how many are moving, out of how many, and what the rest
 * are doing. The whole card opens the map, and the vehicle on it is one of the
 * fleet's own kind: the first that is moving.
 */
@Composable
fun FleetNowCard(home: FleetHome, modifier: Modifier = Modifier, onOpenMap: (() -> Unit)? = null) {
    val shown = home.firstMoving ?: home.positions.firstOrNull()
    HeroCard(
        figure = stringResource(R.string.fleet_now_moving, home.moving),
        line = pluralStringResource(R.plurals.fleet_now_in_all, home.total, home.total),
        foot = stringResource(R.string.fleet_now_idle_offline, home.idle, home.offline),
        picture = vehiclePicture(shown?.truckType ?: "VAN"),
        description = stringResource(R.string.fleet_now_open_map),
        onClick = onOpenMap,
        modifier = modifier,
    )
}
