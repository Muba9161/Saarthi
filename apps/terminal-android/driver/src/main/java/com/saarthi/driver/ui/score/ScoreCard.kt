package com.saarthi.driver.ui.score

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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.saarthi.driver.R
import com.saarthi.driver.ui.design.LineIcon
import com.saarthi.driver.ui.design.Lucide
import com.saarthi.driver.ui.design.SType
import com.saarthi.driver.ui.design.Saarthi
import com.saarthi.driver.ui.design.Skeleton
import com.saarthi.driver.ui.design.card
import com.saarthi.driver.ui.design.pressable

/**
 * The way into My score from the Profile tab: the number on a small dial, its
 * band, and the streak. Tapping anywhere opens the full panel.
 */
@Composable
fun ScoreCard(onOpen: () -> Unit, modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    val model: ScoreViewModel = viewModel()
    val ui by model.ui.collectAsState()
    LaunchedEffect(Unit) { if (ui.view == null) model.refresh() }
    val score = ui.view?.score
    val title = stringResource(R.string.score_card_title)

    Row(
        modifier
            .fillMaxWidth()
            .card()
            .pressable(role = Role.Button, label = title, onClick = onOpen)
            .padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Box(Modifier.size(64.dp), contentAlignment = Alignment.Center) {
            if (score != null) {
                val (_, ink) = bandLook(score.band)
                ScoreDial(score.overall / 100f, ink, size = 64.dp, thickness = 6.dp)
                CountUp(score.overall, style = SType.cardTitle, color = c.fg)
            } else if (ui.loading) {
                Skeleton(Modifier.size(64.dp), color = c.sunken, shine = c.shine, radius = 32.dp)
            } else {
                ScoreDial(0f, c.muted, size = 64.dp, thickness = 6.dp)
                LineIcon(Lucide.gauge, size = 22.dp, color = c.muted)
            }
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(title, style = SType.cardTitle, color = c.fg)
                if (score != null) {
                    val (band, ink) = bandLook(score.band)
                    Text(
                        band,
                        style = SType.microStrong,
                        color = ink,
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(ink.copy(alpha = 0.12f))
                            .padding(horizontal = 8.dp, vertical = 3.dp),
                    )
                }
            }
            when {
                score != null -> Text(
                    pluralStringResource(R.plurals.score_streak_trips, score.streak.current, score.streak.current),
                    style = SType.small,
                    color = c.muted,
                )
                ui.loading -> Skeleton(Modifier.fillMaxWidth(0.6f).height(12.dp), color = c.sunken, shine = c.shine)
                else -> Text(stringResource(R.string.score_card_open), style = SType.small, color = c.muted)
            }
        }
        LineIcon(Lucide.chevronRight, size = 18.dp, color = c.subtle)
    }
}
