package com.saarthi.owner.ui.fleet

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.saarthi.design.ButtonRow
import com.saarthi.design.ButtonTone
import com.saarthi.design.Eyebrow
import com.saarthi.design.IconWell
import com.saarthi.design.LinkButton
import com.saarthi.design.LiveDot
import com.saarthi.design.Lucide
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.SaarthiButton
import com.saarthi.design.StatCard
import com.saarthi.design.StatRow
import com.saarthi.design.card
import com.saarthi.design.pressable
import com.saarthi.owner.R
import com.saarthi.owner.network.AlertsApi
import com.saarthi.owner.network.FleetApi
import com.saarthi.owner.ui.common.PersonAvatar
import com.saarthi.owner.ui.common.PlateChip
import com.saarthi.owner.ui.common.countdown
import com.saarthi.owner.ui.common.rupees
import kotlinx.coroutines.delay

/**
 * The one thing that needs the owner: a driver waiting at a vehicle, or the
 * most serious unread alert, or — said plainly — nothing.
 */
@Composable
fun NeedsYouNow(
    home: FleetHome,
    acting: String?,
    /** False for a role that may see a waiting driver but not decide (a dispatcher). */
    canApprove: Boolean,
    onApprove: (String) -> Unit,
    onReview: (String) -> Unit,
    onOpenAlerts: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val approval = home.approvals.firstOrNull()
    val alert = home.topAlert?.takeIf { it.priority == "CRITICAL" || it.priority == "HIGH" }
    when {
        approval != null -> ApprovalCard(approval, home.approvals.size - 1, acting, canApprove, onApprove, onReview, modifier)
        alert != null -> AlertCard(alert, onOpenAlerts, modifier)
        else -> AllClearCard(modifier)
    }
}

@Composable
private fun ApprovalCard(
    approval: FleetApi.Approval,
    othersWaiting: Int,
    acting: String?,
    canApprove: Boolean,
    onApprove: (String) -> Unit,
    onReview: (String) -> Unit,
    modifier: Modifier,
) {
    val c = Saarthi.colors
    val name = approval.driver?.name?.ifBlank { null } ?: stringResource(R.string.fleet_a_driver)
    Column(
        modifier
            .fillMaxWidth()
            .card(radius = 26.dp, ring = c.warningRing)
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            LiveDot(c.warning)
            Eyebrow(stringResource(R.string.fleet_cards_needs_you_now), color = c.warning, modifier = Modifier.weight(1f))
            approval.secondsUntilEscalation?.let { EscalationPill(it) }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            PersonAvatar(name, size = 56.dp, background = c.sunken, ink = c.fg, photoUrl = approval.driver?.photoUrl)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(stringResource(R.string.fleet_cards_wants_to_drive, name), style = SType.cardTitle, color = c.fg, maxLines = 2, overflow = TextOverflow.Ellipsis)
                PlateChip(approval.registrationNumber)
            }
        }
        ButtonRow {
            if (canApprove) {
                SaarthiButton(
                    stringResource(R.string.fleet_cards_approve),
                    onClick = { onApprove(approval.id) },
                    busy = acting == approval.id,
                    height = 52.dp,
                    modifier = Modifier.weight(1f),
                )
            }
            SaarthiButton(
                stringResource(if (canApprove) R.string.fleet_cards_review else R.string.fleet_cards_view_request),
                onClick = { onReview(approval.id) },
                tone = ButtonTone.SECONDARY,
                enabled = acting == null,
                height = 52.dp,
                modifier = Modifier.weight(1f),
            )
        }
        if (!canApprove) {
            Text(stringResource(R.string.fleet_cards_cannot_approve), style = SType.small, color = c.muted)
        }
        if (othersWaiting > 0) {
            Text(pluralStringResource(R.plurals.fleet_cards_more_waiting, othersWaiting, othersWaiting), style = SType.small, color = c.muted)
        }
    }
}

/** "11:42 left" before the approval escalates, counting down on screen. */
@Composable
private fun EscalationPill(secondsAtRead: Long) {
    val c = Saarthi.colors
    val left by produceState(secondsAtRead, secondsAtRead) {
        while (value > 0) {
            delay(1_000)
            value -= 1
        }
    }
    val late = left <= 0
    Box(
        Modifier
            .clip(CircleShape)
            .background(if (late) c.dangerBg else c.warningBg)
            .padding(horizontal = 10.dp, vertical = 4.dp),
    ) {
        Text(
            if (late) stringResource(R.string.fleet_cards_overdue) else stringResource(R.string.fleet_cards_time_left, countdown(left)),
            style = SType.captionStrong,
            color = if (late) c.danger else c.warning,
        )
    }
}

@Composable
private fun AlertCard(alert: AlertsApi.Alert, onOpenAlerts: () -> Unit, modifier: Modifier) {
    val c = Saarthi.colors
    val critical = alert.priority == "CRITICAL"
    val ink = if (critical) c.danger else c.warning
    Column(
        modifier
            .fillMaxWidth()
            .card(radius = 26.dp, ring = if (critical) c.dangerRing else c.warningRing)
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            LiveDot(ink)
            Eyebrow(stringResource(R.string.fleet_cards_needs_you_now), color = ink)
        }
        Text(alert.title, style = SType.cardTitle, color = c.fg)
        alert.body?.takeIf { it.isNotBlank() }?.let {
            Text(it, style = SType.small, color = c.muted, maxLines = 3, overflow = TextOverflow.Ellipsis)
        }
        LinkButton(stringResource(R.string.fleet_cards_open_alerts), onOpenAlerts, style = SType.smallStrong)
    }
}

@Composable
private fun AllClearCard(modifier: Modifier) {
    val c = Saarthi.colors
    Row(
        modifier
            .fillMaxWidth()
            .card(radius = 26.dp)
            .padding(18.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        IconWell(Lucide.check, well = c.successSoft, ink = c.success, shape = CircleShape)
        Column(Modifier.weight(1f)) {
            Text(stringResource(R.string.fleet_cards_all_clear_title), style = SType.bodyStrong, color = c.fg)
            Text(stringResource(R.string.fleet_cards_all_clear_body), style = SType.small, color = c.muted)
        }
    }
}

/** Trips, papers and FASTag — the three numbers an owner checks every morning. Trips opens the list behind it. */
@Composable
fun MorningTiles(home: FleetHome, modifier: Modifier = Modifier, onTrips: (() -> Unit)? = null, onExpenses: (() -> Unit)? = null) {
    val trips = home.dashboard?.trips
    val compliance = home.dashboard?.compliance
    val due = compliance?.let { it.documentsExpiringSoon + it.documentsExpired }
    val tagsLow = home.fastags.count { it.needsAttention }

    StatRow(modifier) {
        StatCard(
            label = stringResource(R.string.fleet_cards_trips),
            value = (trips?.active ?: home.onTrip).toString(),
            line = when {
                // With an SOS open, "all on time" would be the wrong thing to say.
                trips == null || home.sos.isNotEmpty() -> stringResource(R.string.fleet_cards_on_the_road)
                trips.delayed > 0 -> stringResource(R.string.fleet_cards_late, trips.delayed)
                else -> stringResource(R.string.fleet_cards_all_on_time)
            },
            onClick = onTrips,
        )
        StatCard(
            label = stringResource(R.string.fleet_cards_papers),
            value = when {
                due == null -> "–"
                due == 0 -> stringResource(R.string.fleet_cards_all_set)
                else -> stringResource(R.string.fleet_cards_due, due)
            },
            line = when {
                compliance == null -> stringResource(R.string.fleet_cards_not_shared)
                compliance.documentsExpired > 0 -> stringResource(R.string.fleet_cards_expired, compliance.documentsExpired)
                due == 0 -> stringResource(R.string.fleet_cards_nothing_due)
                else -> stringResource(R.string.fleet_cards_renew_soon)
            },
            highlighted = (due ?: 0) > 0,
        )
        // What the road costs: fuel, slips and tolls over 30 days; a FASTag that needs a look says so.
        StatCard(
            label = stringResource(R.string.fleet_cards_expenses),
            value = home.spent30?.let(::rupees) ?: "–",
            line = if (tagsLow > 0) {
                pluralStringResource(R.plurals.fleet_cards_fastags_need_attention, tagsLow, tagsLow)
            } else {
                stringResource(R.string.fleet_cards_last_30_days)
            },
            onClick = onExpenses,
        )
    }
}

/** "2 trucks would run home empty" — the way into Return loads. */
@Composable
fun BackhaulCard(risks: List<com.saarthi.owner.network.ReturnLoadsApi.EmptyRisk>, modifier: Modifier = Modifier, onOpen: () -> Unit) {
    val c = Saarthi.colors
    val first = risks.first()
    Row(
        modifier
            .fillMaxWidth()
            .card(radius = 26.dp, ring = c.successGlow)
            .pressable(scale = 0.98f, onClick = onOpen)
            .padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        IconWell(Lucide.refresh, well = c.successSoft, ink = c.success, size = 44.dp, radius = 14.dp)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                if (risks.size == 1) stringResource(R.string.fleet_cards_backhaul_one, com.saarthi.owner.ui.common.formatPlate(first.truckRegistration))
                else pluralStringResource(R.plurals.fleet_cards_backhaul_trucks, risks.size, risks.size),
                style = SType.bodyStrong,
                color = c.fg,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                stringResource(R.string.fleet_cards_backhaul_line, first.emptyReturnKm?.toInt()?.toString() ?: "—", first.destinationAddress.substringBefore(',')),
                style = SType.small,
                color = c.muted,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        com.saarthi.design.LineIcon(Lucide.chevronRight, size = 18.dp, color = c.subtle)
    }
}
