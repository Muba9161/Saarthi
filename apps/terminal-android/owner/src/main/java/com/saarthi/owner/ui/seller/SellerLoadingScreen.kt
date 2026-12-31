package com.saarthi.owner.ui.seller

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.saarthi.design.Eyebrow
import com.saarthi.design.GroupLabel
import com.saarthi.design.IconWell
import com.saarthi.design.Lucide
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.StatusPill
import com.saarthi.design.bottomRule
import com.saarthi.design.brandGradient
import com.saarthi.design.card
import com.saarthi.design.rememberPhoto
import com.saarthi.design.rise
import com.saarthi.design.stagger
import com.saarthi.design.tabBarClearance
import com.saarthi.owner.OwnerApp
import com.saarthi.owner.R
import com.saarthi.owner.ui.common.DetailScreen
import com.saarthi.owner.ui.common.FailedCard
import com.saarthi.owner.ui.common.Loadable
import com.saarthi.owner.ui.common.SkeletonCards
import com.saarthi.owner.ui.common.clockOf
import com.saarthi.owner.ui.common.formatPlate
import com.saarthi.owner.ui.common.headerClearance
import com.saarthi.owner.ui.common.rupees
import com.saarthi.owner.ui.orders.orderStatusLook
import com.saarthi.owner.ui.shell.LocalNavigator

/** Every order fleets have placed with the seller, coming first. */
@Composable
fun SellerLoadingScreen(app: OwnerApp) {
    val model = viewModel { SellerModel(app.orders, app.materials) }
    val state by model.state.collectAsStateWithLifecycle()
    val navigator = LocalNavigator.current
    val c = Saarthi.colors
    val top = headerClearance()
    val bottom = tabBarClearance()

    when (val shown = state) {
        Loadable.Loading -> SkeletonCards(modifier = Modifier.padding(start = 22.dp, end = 22.dp, top = top))
        is Loadable.Failed -> FailedCard(shown.message, { model.refresh() }, Modifier.padding(start = 22.dp, end = 22.dp, top = top))
        is Loadable.Ready -> {
            val book = shown.value
            val coming = book.comingToLoad
            val rest = book.orders.filter { it.order.fleetName != null && it !in coming }
            LazyColumn(
                Modifier.fillMaxSize(),
                contentPadding = PaddingValues(start = 22.dp, end = 22.dp, top = top, bottom = bottom),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (coming.isEmpty() && rest.isEmpty()) {
                    item { Text(stringResource(R.string.market_seller_loading_empty), style = SType.small, color = c.muted) }
                }
                if (coming.isNotEmpty()) item { GroupLabel(stringResource(R.string.market_seller_coming_to_load)) }
                items(coming, key = { it.order.id }) { seller ->
                    LoadRow(seller) { navigator.push("load-${seller.order.id}") { SellerOrderScreen(app, seller) { model.refresh(silent = true) } } }
                }
                if (rest.isNotEmpty()) item { GroupLabel(stringResource(R.string.market_seller_other_orders)) }
                items(rest, key = { it.order.id }) { seller ->
                    LoadRow(seller) { navigator.push("load-${seller.order.id}") { SellerOrderScreen(app, seller) { model.refresh(silent = true) } } }
                }
            }
        }
    }
}

/**
 * One order at the seller's gate — the design's "Load the truck".
 *
 * Whether the fleet has paid, which truck is collecting, and what to load.
 * The fleet handles the delivery from here; the customer is never named.
 */
@Composable
fun SellerOrderScreen(app: OwnerApp, seller: SellerOrder, onChanged: () -> Unit) {
    val c = Saarthi.colors
    val order = seller.order
    val look = orderStatusLook(order.status)
    DetailScreen(
        eyebrow = listOfNotNull(stringResource(R.string.market_order_eyebrow, order.reference), order.fleetName).joinToString(" · "),
        title = stringResource(R.string.market_seller_load_title),
    ) {
        Box(
            Modifier
                .fillMaxWidth()
                .height(190.dp)
                .rise()
                .shadow(16.dp, RoundedCornerShape(28.dp), spotColor = Color.Black, ambientColor = Color.Transparent)
                .brandGradient(RoundedCornerShape(28.dp)),
        ) {
            val photo = rememberPhoto(R.drawable.vehicle_tipper)
            if (photo != null) {
                Image(photo, null, contentScale = ContentScale.Fit, modifier = Modifier.align(Alignment.BottomEnd).padding(8.dp).size(width = 150.dp, height = 80.dp))
            }
            Column(Modifier.fillMaxSize().padding(20.dp), verticalArrangement = Arrangement.SpaceBetween) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Eyebrow(if (order.status == "PICKUP") stringResource(R.string.market_seller_load_at_gate) else stringResource(R.string.market_seller_load_collecting), Modifier.weight(1f), color = Color.White.copy(alpha = 0.75f))
                    StatusPill(look.word, background = Color.White.copy(alpha = 0.14f), ink = Color.White, ring = Color.White.copy(alpha = 0.2f))
                }
                Text(
                    order.assignedTruck?.registrationNumber?.let(::formatPlate) ?: stringResource(R.string.market_seller_load_truck_unnamed),
                    style = SType.plate(30.sp, 0.03.em),
                    color = Color.White,
                    maxLines = 1,
                )
                Text(
                    listOfNotNull(
                        order.assignedDriver?.name?.let { stringResource(R.string.market_seller_load_driver, it) },
                        clockOf(order.pickupAt)?.let { stringResource(R.string.market_seller_load_due, it) },
                    ).joinToString("\n"),
                    style = SType.small,
                    color = Color.White.copy(alpha = 0.8f),
                    // Two short lines beside the truck, never across it.
                    modifier = Modifier.widthIn(max = 160.dp),
                )
            }
        }

        Column(Modifier.fillMaxWidth().rise(stagger(1)).card(radius = 26.dp)) {
            val fleet = order.fleetName
            Check(
                done = seller.paid || seller.outsideApp,
                title = when {
                    seller.paid -> if (fleet != null) stringResource(R.string.market_seller_load_paid_by, fleet) else stringResource(R.string.market_seller_load_paid_by_unnamed)
                    seller.outsideApp -> if (fleet != null) stringResource(R.string.market_seller_load_sold_to, fleet) else stringResource(R.string.market_seller_load_sold_to_unnamed)
                    else -> if (fleet != null) stringResource(R.string.market_seller_load_waiting_pay, fleet) else stringResource(R.string.market_seller_load_waiting_pay_unnamed)
                },
                note = listOfNotNull(
                    seller.amount?.let(::rupees),
                    when {
                        seller.paid -> null
                        seller.outsideApp -> stringResource(R.string.market_seller_load_not_through_saarthi)
                        else -> stringResource(R.string.market_seller_load_once_paid)
                    },
                ).joinToString(" · "),
                divider = true,
            )
            Check(
                done = order.assignedTruck != null,
                title = order.assignedTruck?.let { stringResource(R.string.market_seller_load_truck_collecting, formatPlate(it.registrationNumber)) } ?: stringResource(R.string.market_seller_load_fleet_names_truck),
                note = stringResource(R.string.market_seller_load_check_plate),
                divider = true,
            )
            Check(
                done = order.status in setOf("IN_TRANSIT", "DELIVERED", "COMPLETED"),
                title = stringResource(R.string.market_seller_load_what, order.what),
                note = order.originAddress?.let { stringResource(R.string.market_seller_load_at, it) },
                divider = false,
            )
        }
        Text(
            order.fleetName?.let { stringResource(R.string.market_seller_load_fleet_delivers, it) } ?: stringResource(R.string.market_seller_load_fleet_delivers_unnamed),
            style = SType.caption,
            color = c.subtle,
        )
    }
}

@Composable
private fun Check(done: Boolean, title: String, note: String?, divider: Boolean) {
    val c = Saarthi.colors
    Row(
        Modifier
            .fillMaxWidth()
            .bottomRule(c.border, show = divider)
            .padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        IconWell(
            if (done) Lucide.check else Lucide.clock,
            well = if (done) c.successSoft else c.warningSoft,
            ink = if (done) c.success else c.warning,
            size = 34.dp,
            shape = CircleShape,
            iconSize = 16.dp,
        )
        Column(Modifier.weight(1f)) {
            Text(title, style = SType.bodyStrong, color = c.fg, maxLines = 2, overflow = TextOverflow.Ellipsis)
            note?.ifBlank { null }?.let { Text(it, style = SType.caption, color = c.muted) }
        }
    }
}
