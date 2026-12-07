package com.saarthi.driver.ui.score

import android.text.format.DateUtils
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.saarthi.core.network.ScoreDisputeDto
import com.saarthi.core.network.ScoreEventDto
import com.saarthi.driver.R
import com.saarthi.driver.ui.design.IconWell
import com.saarthi.driver.ui.design.pressable
import com.saarthi.driver.ui.design.Lucide
import com.saarthi.driver.ui.design.SType
import com.saarthi.driver.ui.design.Saarthi
import com.saarthi.driver.ui.design.SaarthiCard
import com.saarthi.driver.ui.design.bottomRule
import com.saarthi.driver.ui.design.card
import com.saarthi.driver.ui.design.rise
import java.time.Instant

/** The latest changes to the score, newest first, each disputable where the server allows it. */
@Composable
internal fun ScoreEvents(events: List<ScoreEventDto>, onDispute: (ScoreEventDto) -> Unit, modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    if (events.isEmpty()) {
        SaarthiCard(modifier, padding = PaddingValues(20.dp)) {
            Text(stringResource(R.string.score_events_empty), style = SType.body, color = c.muted)
        }
        return
    }
    val now = remember(events) { System.currentTimeMillis() }
    Column(modifier.fillMaxWidth().card()) {
        events.forEachIndexed { index, event ->
            EventRow(event, now, divided = index < events.lastIndex, onDispute = { onDispute(event) }, delayMs = 260 + 40 * index.coerceAtMost(6))
        }
    }
}

@Composable
private fun EventRow(event: ScoreEventDto, now: Long, divided: Boolean, onDispute: () -> Unit, delayMs: Int) {
    val c = Saarthi.colors
    val gained = event.points > 0
    Row(
        Modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = 64.dp)
            .bottomRule(c.border, show = divided)
            .padding(horizontal = 16.dp, vertical = 12.dp)
            .rise(delayMs, distance = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        IconWell(
            if (gained) Lucide.arrowUp else if (event.points < 0) Lucide.arrowDown else Lucide.check,
            well = if (gained) c.successSoft else if (event.points < 0) c.dangerBg else c.sunken,
            ink = if (gained) c.success else if (event.points < 0) c.danger else c.muted,
            size = 34.dp,
            radius = 11.dp,
            iconSize = 16.dp,
        )
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(event.reason, style = SType.bodyMedium, color = c.fg)
            Text(ago(event.createdAt, now), style = SType.caption, color = c.subtle)
            event.dispute?.let { DisputeState(it) }
            if (event.disputable && event.dispute == null) {
                val label = stringResource(R.string.score_dispute)
                Text(
                    label,
                    style = SType.smallStrong,
                    color = c.primary,
                    modifier = Modifier
                        .padding(top = 2.dp)
                        .clip(CircleShape)
                        .background(c.primaryWash)
                        .pressable(role = Role.Button, label = label, onClick = onDispute)
                        .padding(horizontal = 12.dp, vertical = 5.dp),
                )
            }
        }
        if (event.points != 0) {
            Text(
                signedPoints(event.points),
                style = SType.bodyStrong.copy(fontWeight = FontWeight.Bold),
                color = if (gained) c.success else c.danger,
            )
        }
    }
}

/** Where the driver's dispute stands, and the manager's note once decided. */
@Composable
private fun DisputeState(dispute: ScoreDisputeDto) {
    val c = Saarthi.colors
    val (text, ink) = when (dispute.status) {
        "ACCEPTED" -> stringResource(R.string.score_dispute_accepted) to c.success
        "REJECTED" -> stringResource(R.string.score_dispute_rejected) to c.muted
        else -> stringResource(R.string.score_dispute_pending) to c.warning
    }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(
            Modifier
                .clip(CircleShape)
                .background(ink.copy(alpha = 0.12f))
                .padding(horizontal = 10.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(text, style = SType.microStrong, color = ink)
        }
        dispute.decisionNote?.takeIf { it.isNotBlank() }?.let { note ->
            Text(stringResource(R.string.score_dispute_note, note), style = SType.caption, color = c.muted)
        }
    }
}

/** "3 days ago", in the phone's own words. */
@Composable
private fun ago(iso: String, now: Long): String = remember(iso, now) {
    runCatching { Instant.parse(iso).toEpochMilli() }.getOrNull()
        ?.let { DateUtils.getRelativeTimeSpanString(it, now, DateUtils.MINUTE_IN_MILLIS).toString() }
        .orEmpty()
}
