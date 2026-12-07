package com.saarthi.driver.ui.score

import android.text.format.DateUtils
import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.saarthi.core.network.AchievementDto
import com.saarthi.core.network.ScoreEventDto
import com.saarthi.core.ui.LocalReducedMotion
import com.saarthi.driver.R
import com.saarthi.driver.ui.design.BottomSheet
import com.saarthi.driver.ui.design.Brand
import com.saarthi.driver.ui.design.Confetti
import com.saarthi.driver.ui.design.Ease
import com.saarthi.driver.ui.design.Eyebrow
import com.saarthi.driver.ui.design.LinkButton
import com.saarthi.driver.ui.design.NotesField
import com.saarthi.driver.ui.design.SType
import com.saarthi.driver.ui.design.Saarthi
import com.saarthi.driver.ui.design.SaarthiButton
import java.time.Instant
import kotlin.math.roundToInt

/** A badge up close: what it is, how it is earned, and either when or how far along. */
@Composable
internal fun BadgeSheet(badge: AchievementDto?, onDismiss: () -> Unit) {
    BackHandler(enabled = badge != null, onBack = onDismiss)
    val shown = rememberLast(badge)
    BottomSheet(visible = badge != null, onDismiss = onDismiss) {
        val current = shown ?: return@BottomSheet
        BadgeDetail(current)
    }
}

@Composable
private fun BadgeDetail(badge: AchievementDto) {
    val c = Saarthi.colors
    val finish = tierFinish(badge.tier)
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(
            Modifier
                .fillMaxWidth()
                .height(176.dp)
                .clipToBounds(),
            contentAlignment = Alignment.Center,
        ) {
            // Keyed so each badge opened plays its own entrance.
            key(badge.code) {
                if (badge.earned) {
                    Confetti(colors = listOf(finish.from, finish.to, Brand.saffron, c.success, Color.White), lefts = CONFETTI_LEFTS, fallHeight = 200.dp)
                }
                BadgeMedallion(badge, size = 128.dp, delayMs = 80)
            }
        }
        Text(
            stringResource(finish.label).uppercase(),
            style = SType.microStrong,
            color = if (badge.earned) finish.to else c.subtle,
            modifier = Modifier
                .clip(CircleShape)
                .background(if (badge.earned) finish.glow.copy(alpha = 0.18f) else c.sunken)
                .padding(horizontal = 12.dp, vertical = 5.dp),
        )
        Text(badge.name, style = SType.sheetTitle, color = c.fg, textAlign = TextAlign.Center)
        if (badge.description.isNotBlank()) {
            Text(badge.description, style = SType.lead, color = c.muted, textAlign = TextAlign.Center)
        }
        if (badge.criteria.isNotBlank()) {
            Column(
                Modifier
                    .fillMaxWidth()
                    .padding(top = 4.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(c.sunken)
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Eyebrow(stringResource(R.string.score_badge_how))
                Text(badge.criteria, style = SType.body, color = c.fg)
            }
        }
        if (badge.earned) {
            earnedOn(badge.earnedAt)?.let { date ->
                Text(stringResource(R.string.score_badge_earned_on, date), style = SType.smallStrong, color = c.success)
            }
        } else {
            BadgeProgress(badge.progress.toFloat(), finish)
        }
    }
}

@Composable
private fun BadgeProgress(progress: Float, finish: TierFinish) {
    val c = Saarthi.colors
    val reduced = LocalReducedMotion.current
    val target = progress.coerceIn(0f, 1f)
    val fill = remember { Animatable(if (reduced) target else 0f) }
    LaunchedEffect(target) { if (!reduced) fill.animateTo(target, tween(1_100, 300, Ease.out)) }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(stringResource(R.string.score_badge_locked), style = SType.smallStrong, color = c.fg)
            Text(
                stringResource(R.string.score_badge_progress, (target * 100).roundToInt()),
                style = SType.small,
                color = c.muted,
            )
        }
        Box(
            Modifier
                .fillMaxWidth()
                .height(8.dp)
                .clip(CircleShape)
                .background(c.track),
        ) {
            if (fill.value > 0f) {
                Box(
                    Modifier
                        .fillMaxWidth(fill.value)
                        .fillMaxHeight()
                        .clip(CircleShape)
                        .background(Brush.horizontalGradient(listOf(finish.from, finish.to))),
                )
            }
        }
    }
}

/**
 * The driver's side of a deduction, sent to the fleet manager.
 *
 * What was typed is kept if sending fails; the sheet closes only once the
 * fleet has it. The minimum length is the server's (`raiseScoreDisputeSchema`).
 */
@Composable
internal fun DisputeSheet(
    event: ScoreEventDto?,
    onSend: (event: ScoreEventDto, reason: String, onDone: (String?) -> Unit) -> Unit,
    onSent: () -> Unit,
    onDismiss: () -> Unit,
) {
    val c = Saarthi.colors
    var reason by rememberSaveable(event?.id) { mutableStateOf("") }
    var busy by remember(event?.id) { mutableStateOf(false) }
    var problem by remember(event?.id) { mutableStateOf<String?>(null) }
    val shown = rememberLast(event)
    val failed = stringResource(R.string.score_dispute_failed)
    val close = { if (!busy) onDismiss() }

    BackHandler(enabled = event != null, onBack = close)
    BottomSheet(visible = event != null, onDismiss = close) {
        val current = shown ?: return@BottomSheet
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(stringResource(R.string.score_dispute_title), style = SType.sheetTitle, color = c.fg)
            Row(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(c.dangerBg)
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(current.reason, style = SType.small, color = c.fg, modifier = Modifier.weight(1f))
                Text(signedPoints(current.points), style = SType.bodyStrong.copy(fontWeight = FontWeight.Bold), color = c.danger)
            }
            Text(stringResource(R.string.score_dispute_body), style = SType.lead, color = c.muted)
            NotesField(
                value = reason,
                onValueChange = {
                    reason = it.take(MAX_REASON)
                    problem = null
                },
                label = stringResource(R.string.score_dispute_label),
                placeholder = stringResource(R.string.score_dispute_hint),
            )
            problem?.let { Text(it, style = SType.small, color = c.danger) }
            SaarthiButton(
                text = stringResource(R.string.score_dispute_send),
                busy = busy,
                busyText = stringResource(R.string.score_dispute_sending),
                enabled = reason.trim().length >= MIN_REASON && !busy,
                onClick = {
                    busy = true
                    onSend(current, reason) { message ->
                        busy = false
                        if (message == null) onSent() else problem = message.ifBlank { failed }
                    }
                },
            )
            LinkButton(
                stringResource(R.string.action_cancel),
                close,
                Modifier.align(Alignment.CenterHorizontally),
                color = c.muted,
                enabled = !busy,
            )
        }
    }
}

/**
 * The last non-null [value], so a sheet keeps drawing what it showed while it
 * slides away after its subject is cleared. Not state: it never triggers a redraw.
 */
@Composable
private fun <T : Any> rememberLast(value: T?): T? {
    val last = remember { arrayOfNulls<Any>(1) }
    if (value != null) last[0] = value
    @Suppress("UNCHECKED_CAST")
    return last[0] as T?
}

/** "+2" or "−5", with a true minus sign. */
internal fun signedPoints(points: Int): String = if (points > 0) "+$points" else "−${-points}"

/** The date a badge was earned, in the phone's own format. */
@Composable
private fun earnedOn(iso: String?): String? {
    val context = LocalContext.current
    return remember(iso) {
        iso?.let { runCatching { Instant.parse(it).toEpochMilli() }.getOrNull() }
            ?.let { DateUtils.formatDateTime(context, it, DateUtils.FORMAT_SHOW_DATE or DateUtils.FORMAT_SHOW_YEAR) }
    }
}

private const val MIN_REASON = 10
private const val MAX_REASON = 500
private val CONFETTI_LEFTS = listOf(0.08f, 0.18f, 0.27f, 0.36f, 0.46f, 0.55f, 0.64f, 0.73f, 0.83f, 0.92f, 0.22f, 0.6f)
