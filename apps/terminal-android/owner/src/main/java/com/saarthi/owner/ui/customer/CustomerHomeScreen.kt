package com.saarthi.owner.ui.customer

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.saarthi.design.Eyebrow
import com.saarthi.design.IconWell
import com.saarthi.design.LineIcon
import com.saarthi.design.LinkButton
import com.saarthi.design.Lucide
import com.saarthi.design.PictureCard
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.card
import com.saarthi.design.pressable
import com.saarthi.design.rise
import com.saarthi.design.stagger
import com.saarthi.design.tabBarClearance
import com.saarthi.design.vehiclePicture
import com.saarthi.owner.OwnerApp
import com.saarthi.owner.R
import com.saarthi.owner.network.RequirementsApi
import com.saarthi.owner.network.TravelPackagesApi
import com.saarthi.owner.ui.common.FailedCard
import com.saarthi.owner.ui.common.Loadable
import com.saarthi.owner.ui.common.SkeletonCards
import com.saarthi.owner.ui.common.headerClearance
import com.saarthi.owner.ui.festive.FestiveGreeting
import com.saarthi.owner.ui.news.HeadlinesCard
import com.saarthi.owner.ui.shell.LocalNavigator
import com.saarthi.owner.ui.shell.ShellActions
import kotlinx.coroutines.delay

private const val REFRESH_MS = 45_000L

/**
 * The customer's front door — the design's Customer · Home.
 *
 * One question, four ways to answer it, and the requests and orders already
 * in hand. Verified fleets source and deliver; the customer deals only with
 * the fleet it chooses.
 */
@Composable
fun CustomerHomeScreen(app: OwnerApp, actions: ShellActions) {
    val model = viewModel { CustomerModel(app.requirements, app.orders, app.travel) }
    val state by model.state.collectAsStateWithLifecycle()
    val navigator = LocalNavigator.current
    val c = Saarthi.colors

    LaunchedEffect(Unit) {
        while (true) {
            delay(REFRESH_MS)
            model.refresh(silent = true)
        }
    }

    val post = { kind: String ->
        model.startPost(kind)
        actions.selectTab(POST_TAB)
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
        Text(stringResource(R.string.customer_home_title), style = SType.title, color = c.fg, modifier = Modifier.rise())
        Column(Modifier.rise(stagger(1)), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                PictureCard(stringResource(R.string.customer_kind_material), vehiclePicture("TRUCK"), stringResource(R.string.customer_post_material)) { post(RequirementsApi.KIND_MATERIAL) }
                PictureCard(stringResource(R.string.customer_kind_freight), vehiclePicture("CARGO_VAN"), stringResource(R.string.customer_post_freight)) { post(RequirementsApi.KIND_FREIGHT) }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                PictureCard(stringResource(R.string.customer_kind_cab), vehiclePicture("TAXI"), stringResource(R.string.customer_post_cab)) { post(RequirementsApi.KIND_CAB) }
                PictureCard(stringResource(R.string.customer_kind_tour), vehiclePicture("BUS"), stringResource(R.string.customer_post_tour)) { post(RequirementsApi.KIND_TOUR) }
            }
        }

        // Ready-made trips from travel operators, where the plan and role allow it.
        val account = app.session.account.collectAsStateWithLifecycle().value
        if (account != null && account.can(TravelPackagesApi.CAN_BROWSE) && account.hasFeature(TravelPackagesApi.FEATURE)) {
            Row(
                Modifier
                    .fillMaxWidth()
                    .rise(stagger(1))
                    .card(radius = 26.dp)
                    .pressable(scale = 0.99f, label = stringResource(R.string.customer_home_book_ready_trip)) {
                        actions.selectTab("packages")
                    }
                    .padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                IconWell(Lucide.bus, well = c.successSoft, ink = c.success, size = 40.dp, radius = 12.dp, iconSize = 18.dp)
                Column(Modifier.weight(1f)) {
                    Eyebrow(stringResource(R.string.customer_book_a_trip))
                    Text(stringResource(R.string.customer_home_trips_line), style = SType.rowTitle, color = c.fg)
                }
                LineIcon(Lucide.chevronRight, size = 18.dp, color = c.subtle)
            }
        }

        Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(stringResource(R.string.customer_your_orders), style = SType.section, color = c.fg, modifier = Modifier.weight(1f))
            (state as? Loadable.Ready)?.value?.let { book ->
                LinkButton(stringResource(R.string.customer_home_all, book.requests.size + book.orders.size), { actions.selectTab("orders") }, style = SType.smallStrong)
            }
        }

        when (val shown = state) {
            Loadable.Loading -> SkeletonCards(count = 2)
            is Loadable.Failed -> FailedCard(shown.message, { model.refresh() })
            is Loadable.Ready -> {
                val book = shown.value
                if (book.openRequests.isEmpty() && book.orders.isEmpty()) {
                    Text(
                        stringResource(R.string.customer_home_empty),
                        style = SType.small,
                        color = c.muted,
                    )
                }
                book.openRequests.take(3).forEach { request ->
                    RequestRow(request) {
                        navigator.push("bids-${request.id}") { CustomerBidsScreen(app, request) { model.refresh(silent = true) } }
                    }
                }
                book.orders.filter { it.open }.take(3).forEach { order ->
                    CustomerOrderRow(order) {
                        navigator.push("order-${order.id}") { CustomerOrderScreen(app, order) { model.refresh(silent = true) } }
                    }
                }
            }
        }
    }
}
