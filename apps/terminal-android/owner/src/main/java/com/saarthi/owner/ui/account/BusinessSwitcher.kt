package com.saarthi.owner.ui.account

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.saarthi.design.IconWell
import com.saarthi.design.InfoRow
import com.saarthi.design.InlineSpinner
import com.saarthi.design.Lucide
import com.saarthi.design.NoticeTone
import com.saarthi.design.Saarthi
import com.saarthi.design.card
import com.saarthi.owner.R
import com.saarthi.owner.data.SessionStore
import com.saarthi.owner.network.OwnerApi
import com.saarthi.owner.ui.common.DetailScreen
import com.saarthi.owner.ui.common.RevealedNotice
import com.saarthi.owner.ui.common.Words
import com.saarthi.owner.ui.common.readable
import kotlinx.coroutines.launch

/** What kind of business an organisation type is, in a word. */
fun businessKind(type: String): String = when (type) {
    "FLEET_OWNER", "ENTERPRISE" -> Words.get(R.string.people_business_fleet)
    "MOBILITY_PROVIDER" -> Words.get(R.string.people_business_travel)
    "CUSTOMER" -> Words.get(R.string.people_business_customer)
    "SUPPLIER" -> Words.get(R.string.people_business_seller)
    "TRUCK_ASSOCIATION" -> Words.get(R.string.people_business_association)
    "PLATFORM" -> Words.get(R.string.people_business_team)
    else -> type.lowercase().replace('_', ' ')
}

private fun businessIcon(type: String): String = when (type) {
    "FLEET_OWNER", "ENTERPRISE" -> Lucide.truck
    "MOBILITY_PROVIDER" -> Lucide.car
    "PERSONAL" -> Lucide.home
    "SUPPLIER" -> Lucide.box
    "TRUCK_ASSOCIATION" -> Lucide.users
    else -> Lucide.briefcase
}

/** "Your businesses": one sign-in can belong to several, and this is where to go between them. */
@Composable
internal fun BusinessesScreen(account: SessionStore.Account, api: OwnerApi) {
    DetailScreen(eyebrow = stringResource(R.string.people_account), title = stringResource(R.string.people_account_businesses)) {
        BusinessSwitcher(account, api)
    }
}

/**
 * Every business this person belongs to, the current one outlined and ticked;
 * tap another to act for it. The app reopens on that business's own home.
 */
@Composable
fun BusinessSwitcher(account: SessionStore.Account, api: OwnerApi, modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    val scope = rememberCoroutineScope()
    var switching by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }

    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        account.businesses.forEach { business ->
            val current = business.id == account.organizationId
            InfoRow(
                businessIcon(business.type),
                business.name,
                businessKind(business.type),
                Modifier
                    .card(radius = 26.dp)
                    .then(if (current) Modifier.border(1.dp, c.primary, RoundedCornerShape(26.dp)) else Modifier)
                    .padding(horizontal = 18.dp, vertical = 6.dp),
                onClick = if (current || switching != null) {
                    null
                } else {
                    {
                        switching = business.id
                        error = null
                        scope.launch {
                            runCatching { api.switchOrganization(business.id) }
                                .onFailure { error = it.readable() }
                            switching = null
                        }
                    }
                },
                control = when {
                    switching == business.id -> ({ InlineSpinner(color = c.primary, size = 18.dp) })
                    current -> ({ IconWell(Lucide.check, well = c.action, ink = c.onAction, size = 28.dp, shape = CircleShape, iconSize = 14.dp, stroke = 3f) })
                    else -> null
                },
            )
        }
        error?.let { RevealedNotice(it, NoticeTone.DANGER) }
    }
}
