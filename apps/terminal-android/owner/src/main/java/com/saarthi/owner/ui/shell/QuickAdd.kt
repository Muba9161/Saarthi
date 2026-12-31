package com.saarthi.owner.ui.shell

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.saarthi.design.BottomSheet
import com.saarthi.design.IconWell
import com.saarthi.design.LineIcon
import com.saarthi.design.Lucide
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.bottomRule
import com.saarthi.design.card
import com.saarthi.design.pressable
import com.saarthi.owner.OwnerApp
import com.saarthi.owner.R
import com.saarthi.owner.data.AccountType
import com.saarthi.owner.data.SessionStore
import com.saarthi.owner.network.DriversApi
import com.saarthi.owner.network.TripsApi
import com.saarthi.owner.ui.assistant.AssistantScreen
import com.saarthi.owner.ui.common.DetailScreen
import com.saarthi.owner.ui.common.Words
import com.saarthi.owner.ui.costs.CostAccess
import com.saarthi.owner.ui.costs.CostTab
import com.saarthi.owner.ui.costs.FillUpScreen
import com.saarthi.owner.ui.costs.ServiceLogScreen
import com.saarthi.owner.ui.drivers.AddDriverScreen
import com.saarthi.owner.ui.personal.VehiclePapersPicker
import com.saarthi.owner.ui.seller.NewListingFlow
import com.saarthi.owner.ui.trips.NewTripScreen
import com.saarthi.owner.ui.trips.TripScreen

/** One line of the "+" sheet. */
@Immutable
class QuickAction(val icon: String, val title: String, val detail: String, val highlighted: Boolean = false, val open: () -> Unit)

/**
 * What the "+" in the bar offers this person, in the order they reach for it.
 *
 * Only what the role and the plan allow is listed, by the same rules as the
 * screens themselves, so nothing here opens onto a refusal.
 */
fun quickActionsFor(
    app: OwnerApp,
    account: SessionStore.Account,
    navigator: Navigator,
    doors: AppDoors,
    selectTab: (String) -> Unit,
): List<QuickAction> = buildList {
    val costs = CostAccess(account)
    val runsVehicles = account.accountType in setOf(AccountType.FLEET, AccountType.TRAVEL, AccountType.PERSONAL)
    if (account.mayAskSaarthi()) {
        add(
            QuickAction(Lucide.sparkles, Words.get(R.string.ui_ask_saarthi), Words.get(R.string.ui_quick_ask_detail), highlighted = true) {
                navigator.push("assistant") { AssistantScreen(app.assistant, account) }
            },
        )
    }
    if (account.accountType == AccountType.SELLER) {
        add(
            QuickAction(Lucide.box, Words.get(R.string.market_stock_add_listing), Words.get(R.string.ui_quick_listing_detail)) {
                // Over the stock it joins, which reads the new listing back in.
                selectTab("stock")
                navigator.push("new-listing") { NewListingFlow(app, account) }
            },
        )
    }
    if (runsVehicles) {
        if (costs.logFuel && CostTab.FUEL in costs.tabs) {
            add(
                QuickAction(Lucide.fuel, Words.get(R.string.costs_log_fill_up), Words.get(R.string.ui_quick_fuel_detail)) {
                    navigator.push("fill-up-null") { FillUpScreen(app, null, onSaved = {}) }
                },
            )
        }
        if (account.can(TripsApi.CAN_MANAGE)) {
            add(
                QuickAction(Lucide.route, Words.get(R.string.net_trips_new_trip), Words.get(R.string.ui_quick_trip_detail)) {
                    navigator.push("new-trip") {
                        NewTripScreen(app, account, vehicle = null) { created ->
                            navigator.replace("trip-${created.id}") { TripScreen(app, created) }
                        }
                    }
                },
            )
        }
    }
    doors.rideAlong?.let { open ->
        add(QuickAction(Lucide.users, Words.get(R.string.rides_along_title), Words.get(R.string.rides_along_detail), open = open))
    }
    if (runsVehicles) {
        add(
            QuickAction(Lucide.fileText, Words.get(R.string.ui_quick_paper), Words.get(R.string.ui_quick_paper_detail)) {
                if (account.accountType == AccountType.PERSONAL) {
                    selectTab("papers")
                } else {
                    navigator.push("papers") {
                        DetailScreen(eyebrow = account.organizationName, title = Words.get(R.string.fleet_personal_header_your_papers)) { VehiclePapersPicker(app) }
                    }
                }
            },
        )
    }
    if (runsVehicles) {
        if (account.accountType != AccountType.PERSONAL && account.can(DriversApi.CAN_MANAGE)) {
            add(
                QuickAction(Lucide.user, Words.get(R.string.fleet_list_add_driver), Words.get(R.string.ui_quick_driver_detail)) {
                    navigator.push("add-driver") { AddDriverScreen(app, account) {} }
                },
            )
        }
        if (costs.manageServicing && CostTab.SERVICING in costs.tabs) {
            add(
                QuickAction(Lucide.wrench, Words.get(R.string.costs_log_servicing), Words.get(R.string.ui_quick_service_detail)) {
                    navigator.push("service-log-null") { ServiceLogScreen(app, null, onSaved = {}) }
                },
            )
        }
    }
}

/** Both, as the server asks: the role may use the assistant and the plan includes it. */
fun SessionStore.Account.mayAskSaarthi(): Boolean = can("ai.use") && hasFeature("ai.copilot")

/** The sheet behind the "+": one question, and everything that can be done from here. */
@Composable
fun QuickAddSheet(visible: Boolean, actions: List<QuickAction>, onDismiss: () -> Unit) {
    val c = Saarthi.colors
    BottomSheet(visible = visible, onDismiss = onDismiss) {
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Text(stringResource(R.string.ui_quick_title), style = SType.title, color = c.fg)
            Column(Modifier.fillMaxWidth().card(radius = 26.dp).padding(horizontal = 16.dp, vertical = 4.dp)) {
                actions.forEachIndexed { index, action ->
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .bottomRule(c.border, show = index < actions.lastIndex)
                            .pressable(scale = 0.99f, label = action.title) {
                                onDismiss()
                                action.open()
                            }
                            .heightIn(min = 66.dp)
                            .padding(vertical = 9.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(13.dp),
                    ) {
                        IconWell(action.icon, well = c.primarySoft, ink = if (action.highlighted) c.primary else c.fg)
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                            Text(action.title, style = SType.bodyStrong, color = c.fg)
                            Text(action.detail, style = SType.small, color = c.muted)
                        }
                        LineIcon(Lucide.chevronRight, size = 18.dp, color = c.subtle)
                    }
                }
            }
        }
    }
}
