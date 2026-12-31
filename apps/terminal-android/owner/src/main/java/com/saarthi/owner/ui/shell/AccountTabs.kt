package com.saarthi.owner.ui.shell

import androidx.compose.runtime.Composable
import com.saarthi.design.Lucide
import com.saarthi.owner.OwnerApp
import com.saarthi.owner.R
import com.saarthi.owner.data.AccountType
import com.saarthi.owner.data.SessionStore
import com.saarthi.owner.ui.account.AccountScreen
import com.saarthi.owner.ui.alerts.AlertsScreen
import com.saarthi.owner.ui.association.associationTabs
import com.saarthi.owner.ui.common.Words
import com.saarthi.owner.ui.customer.customerTabs
import com.saarthi.owner.ui.fleet.fleetTabs
import com.saarthi.owner.ui.home.businessTabs
import com.saarthi.owner.ui.personal.personalTabs
import com.saarthi.owner.ui.seller.sellerTabs
import com.saarthi.owner.ui.travel.travelTabs

/** The account's key, whoever is signed in. */
internal const val ACCOUNT_TAB = "account"

/** The alerts' key, where an account keeps them in its bar. */
internal const val ALERTS_TAB = "alerts"

/** The alerts as a place in the bar, for the accounts whose day is made of them. */
fun alertsTab(app: OwnerApp) = TabSpec(
    key = ALERTS_TAB,
    label = Words.get(R.string.ui_alerts),
    icon = Lucide.bell,
    header = null,
    content = { actions -> AlertsScreen(api = app.alerts, onBack = null, onFollow = actions.followAlert) },
)

/**
 * Which tabs an account opens on — each kind of business lists its own.
 *
 * The Account tab is added after these by the shell, the same for everyone.
 */
@Composable
fun tabsFor(app: OwnerApp, account: SessionStore.Account): List<TabSpec> = when (account.accountType) {
    AccountType.FLEET -> fleetTabs(app, account)
    AccountType.CUSTOMER -> customerTabs(app, account)
    AccountType.SELLER -> sellerTabs(app, account)
    AccountType.TRAVEL -> travelTabs(app, account)
    AccountType.ASSOCIATION -> associationTabs(app, account)
    AccountType.PERSONAL -> personalTabs(app, account)
    else -> businessTabs(app, account)
}

/**
 * The last tab of every account: who is signed in, how the app looks, the way out.
 *
 * Opened from the person's picture in the header. An association has few
 * places of its own, so there it stands in the bar as well.
 */
fun accountTab(app: OwnerApp, account: SessionStore.Account, onSignOut: () -> Unit) = TabSpec(
    key = ACCOUNT_TAB,
    label = Words.get(R.string.people_account),
    icon = Lucide.user,
    header = TabHeader(Words.get(R.string.people_your_account), Words.get(R.string.people_account)),
    inBar = account.accountType == AccountType.ASSOCIATION,
    content = {
        AccountScreen(account = account, preferences = app.phone, versionName = app.build.versionName, festive = app.festive, api = app.api, places = app.places, onSignOut = onSignOut)
    },
)
