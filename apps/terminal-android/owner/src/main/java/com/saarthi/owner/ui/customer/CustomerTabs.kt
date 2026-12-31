package com.saarthi.owner.ui.customer

import com.saarthi.design.Lucide
import com.saarthi.owner.OwnerApp
import com.saarthi.owner.R
import com.saarthi.owner.data.SessionStore
import com.saarthi.owner.network.TravelPackagesApi
import com.saarthi.owner.ui.common.Words
import com.saarthi.owner.ui.shell.TabHeader
import com.saarthi.owner.ui.shell.TabSpec
import com.saarthi.owner.ui.shell.alertsTab

/** A customer's tabs, as the design lays them out: Home, Post, Orders. */
fun customerTabs(app: OwnerApp, account: SessionStore.Account): List<TabSpec> = listOfNotNull(
    TabSpec(
        key = "home",
        label = Words.get(R.string.customer_tab_home),
        icon = Lucide.home,
        header = TabHeader(account.organizationName, Words.get(R.string.customer_tab_home_title, account.firstName)),
        content = { actions -> CustomerHomeScreen(app, actions) },
    ),
    TabSpec(
        key = POST_TAB,
        label = Words.get(R.string.customer_tab_post),
        icon = Lucide.plus,
        header = TabHeader(Words.get(R.string.customer_tab_post_eyebrow), Words.get(R.string.customer_tab_post_title)),
        inBar = false,
        content = { actions -> PostRequirementScreen(app, actions) },
    ),
    // Ready-made trips from travel operators, where the plan and role allow it.
    TabSpec(
        key = "packages",
        label = Words.get(R.string.customer_book_a_trip),
        icon = Lucide.car,
        header = TabHeader(Words.get(R.string.customer_travel), Words.get(R.string.customer_book_a_trip)),
        content = { PackagesTab(app) },
    ).takeIf { account.mayBookTrips() },
    TabSpec(
        key = "orders",
        label = Words.get(R.string.customer_tab_orders),
        icon = Lucide.box,
        header = TabHeader(Words.get(R.string.customer_tab_orders_eyebrow), Words.get(R.string.customer_your_orders)),
        content = { CustomerOrdersScreen(app) },
    ),
    alertsTab(app),
)

/** The "+" of a customer: say what is needed, and verified fleets answer. */
internal const val POST_TAB = "post"

private fun SessionStore.Account.mayBookTrips(): Boolean = can(TravelPackagesApi.CAN_BROWSE) && hasFeature(TravelPackagesApi.FEATURE)
