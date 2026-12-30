package com.saarthi.owner.ui.seller

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.saarthi.design.HeroCard
import com.saarthi.design.LineIcon
import com.saarthi.design.LinkButton
import com.saarthi.design.Lucide
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.StatCard
import com.saarthi.design.StatRow
import com.saarthi.design.card
import com.saarthi.design.pressable
import com.saarthi.design.rememberPhoto
import com.saarthi.design.rise
import com.saarthi.design.stagger
import com.saarthi.design.tabBarClearance
import com.saarthi.design.vehiclePicture
import com.saarthi.owner.OwnerApp
import com.saarthi.owner.R
import com.saarthi.owner.ui.common.FailedCard
import com.saarthi.owner.ui.common.Loadable
import com.saarthi.owner.ui.common.SkeletonCards
import com.saarthi.owner.ui.common.clockOf
import com.saarthi.owner.ui.common.dayOf
import com.saarthi.owner.ui.common.headerClearance
import com.saarthi.owner.ui.common.rupees
import com.saarthi.owner.ui.festive.FestiveGreeting
import com.saarthi.owner.ui.jobs.Pill
import com.saarthi.owner.ui.news.HeadlinesCard
import com.saarthi.owner.ui.shell.LocalNavigator
import com.saarthi.owner.ui.shell.ShellActions
import kotlinx.coroutines.delay

private const val REFRESH_MS = 45_000L

/**
 * The seller's home — the design's Seller · Home.
 *
 * Which fleets' trucks are coming to load and whether each has paid, the
 * three numbers a yard checks, and the way to the stock fleets see. Fleets
 * buy and send their own trucks; the seller loads, and never delivers.
 */
@Composable
fun SellerHomeScreen(app: OwnerApp, actions: ShellActions) {
    val model = viewModel { SellerModel(app.orders, app.materials) }
    val state by model.state.collectAsStateWithLifecycle()
    val navigator = LocalNavigator.current
    val c = Saarthi.colors

    LaunchedEffect(Unit) {
        while (true) {
            delay(REFRESH_MS)
            model.refresh(silent = true)
        }
    }

    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(start = 22.dp, end = 22.dp, top = headerClearance(), bottom = tabBarClearance()),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        FestiveGreeting(app, Modifier.rise())
        HeadlinesCard(app, Modifier.rise(stagger(1)))
        when (val shown = state) {
            Loadable.Loading -> SkeletonCards()
            is Loadable.Failed -> FailedCard(shown.message, { model.refresh() })
            is Loadable.Ready -> {
                val book = shown.value
                val coming = book.comingToLoad
                val paidCount = coming.count { it.paid }
                HeroCard(
                    figure = if (coming.isEmpty()) stringResource(R.string.market_seller_no_trucks_due) else pluralStringResource(R.plurals.market_seller_trucks, coming.size, coming.size),
                    figureStyle = if (coming.isEmpty()) SType.title else SType.figure,
                    line = stringResource(R.string.market_seller_coming_to_load),
                    foot = if (coming.isEmpty()) null else stringResource(R.string.market_seller_paid_awaiting, paidCount, coming.size - paidCount),
                    picture = vehiclePicture("TRUCK"),
                    onClick = { actions.selectTab("loading") },
                    modifier = Modifier.rise(),
                )

                StatRow(Modifier.rise(stagger(1))) {
                    val fleets = book.orders.filter { it.order.open }.mapNotNull { it.order.fleetName }.distinct().size
                    val low = book.listings.count { it.low }
                    StatCard(
                        stringResource(R.string.market_seller_orders),
                        book.orders.count { it.order.open }.toString(),
                        pluralStringResource(R.plurals.market_seller_from_fleets, fleets, fleets),
                        onClick = { actions.selectTab("loading") },
                    )
                    StatCard(
                        stringResource(R.string.market_seller_received),
                        rupeesShort(book.receivedThisMonth()),
                        stringResource(R.string.market_seller_more_due, book.awaitingPayment.size),
                        onClick = { actions.selectTab("money") },
                    )
                    StatCard(
                        stringResource(R.string.market_seller_stock),
                        if (low == 0) stringResource(R.string.market_seller_stock_fine) else stringResource(R.string.market_seller_stock_low, low),
                        stringResource(R.string.market_seller_see_stock),
                        highlighted = low > 0,
                        onClick = { actions.selectTab("stock") },
                    )
                }

                Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.market_seller_coming_to_load), style = SType.section, color = c.fg, modifier = Modifier.weight(1f))
                    LinkButton(stringResource(R.string.market_seller_all_orders), { actions.selectTab("loading") }, style = SType.smallStrong)
                }
                if (coming.isEmpty()) {
                    Text(stringResource(R.string.market_seller_home_empty), style = SType.small, color = c.muted)
                }
                coming.take(4).forEach { seller ->
                    LoadRow(seller) { navigator.push("load-${seller.order.id}") { SellerOrderScreen(app, seller) { model.refresh(silent = true) } } }
                }
                Text(
                    stringResource(R.string.market_seller_home_footnote),
                    style = SType.caption,
                    color = c.subtle,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }
        }
    }
}

/** ₹2.84L, ₹37k — the short form a tile has room for. */
internal fun rupeesShort(amount: Double): String = when {
    amount >= 1_00_00_000 -> "₹%.1fCr".format(amount / 1_00_00_000)
    amount >= 1_00_000 -> "₹%.1fL".format(amount / 1_00_000)
    amount >= 1_000 -> "₹%.0fk".format(amount / 1_000)
    else -> rupees(amount)
}

/** One fleet's truck coming for its order: paid or not, and when. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun LoadRow(seller: SellerOrder, onOpen: () -> Unit) {
    val c = Saarthi.colors
    val order = seller.order
    Row(
        Modifier
            .fillMaxWidth()
            .card(radius = 26.dp, ring = if (seller.paid) c.primaryRing else c.ring)
            .pressable(scale = 0.98f, onClick = onOpen)
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        val photo = rememberPhoto(R.drawable.vehicle_tipper)
        Box(Modifier.size(width = 70.dp, height = 48.dp).clip(RoundedCornerShape(12.dp)).background(c.sunken), contentAlignment = Alignment.Center) {
            if (photo != null) Image(photo, null, contentScale = ContentScale.Fit, modifier = Modifier.padding(4.dp))
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(order.what, style = SType.bodyStrong, color = c.fg, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(order.fleetName ?: stringResource(R.string.market_seller_a_fleet), style = SType.caption, color = c.muted, maxLines = 1)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                when {
                    seller.paid -> Pill(seller.amount?.let { stringResource(R.string.market_seller_paid_amount, rupees(it)) } ?: stringResource(R.string.market_seller_paid), c.successBg, c.success)
                    seller.outsideApp -> Pill(seller.amount?.let(::rupees) ?: stringResource(R.string.market_seller_sold), c.sunken, c.muted)
                    else -> Pill(stringResource(R.string.market_seller_payment_due), c.warningBg, c.warning)
                }
                (if (seller.comingToLoad) clockOf(order.pickupAt)?.let { stringResource(R.string.market_seller_truck_at, it) } else dayOf(order.pickupAt)?.let { stringResource(R.string.market_seller_picked_up, it) })?.let {
                    Text(it, style = SType.caption, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.align(Alignment.CenterVertically))
                }
            }
        }
        LineIcon(Lucide.chevronRight, size = 18.dp, color = c.subtle)
    }
}
