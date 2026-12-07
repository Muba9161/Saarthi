package com.saarthi.driver.ui.score

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.saarthi.core.network.AchievementDto
import com.saarthi.core.network.DriverScoreViewDto
import com.saarthi.core.network.ScoreEventDto
import com.saarthi.core.ui.LocalReducedMotion
import com.saarthi.core.ui.TerminalViewModel
import com.saarthi.driver.R
import com.saarthi.driver.ui.design.CircleButton
import com.saarthi.driver.ui.design.Ease
import com.saarthi.driver.ui.design.GroupLabel
import com.saarthi.driver.ui.design.LinkButton
import com.saarthi.driver.ui.design.Lucide
import com.saarthi.driver.ui.design.NoticeCard
import com.saarthi.driver.ui.design.NoticeTone
import com.saarthi.driver.ui.design.SType
import com.saarthi.driver.ui.design.Saarthi
import com.saarthi.driver.ui.design.Skeleton
import com.saarthi.driver.ui.design.SystemBars
import com.saarthi.driver.ui.design.card
import com.saarthi.driver.ui.design.rise
import com.saarthi.driver.ui.design.stagger

/**
 * My score: the number and its band, the streak road, the badges, and the
 * recent changes, with a deduction disputable from where it is listed.
 *
 * Slides in from the right over the shift, as Notices does; Back closes it.
 */
@Composable
fun ScorePanel(visible: Boolean, cockpit: TerminalViewModel, onClose: () -> Unit, onToast: (String) -> Unit) {
    val reduced = LocalReducedMotion.current
    AnimatedVisibility(
        visible = visible,
        enter = if (reduced) EnterTransition.None else slideInHorizontally(tween(500, easing = Ease.out)) { it },
        exit = if (reduced) ExitTransition.None else slideOutHorizontally(tween(300, easing = Ease.standard)) { it },
    ) {
        ScoreContent(cockpit, onClose, onToast)
    }
}

@Composable
private fun ScoreContent(cockpit: TerminalViewModel, onClose: () -> Unit, onToast: (String) -> Unit) {
    val c = Saarthi.colors
    val model: ScoreViewModel = viewModel()
    val ui by model.ui.collectAsState()
    val state by cockpit.uiState.collectAsState()
    var openBadge by rememberSaveable { mutableStateOf<String?>(null) }
    var disputing by rememberSaveable { mutableStateOf<String?>(null) }
    val sent = stringResource(R.string.score_dispute_sent)

    LaunchedEffect(Unit) { model.refresh() }
    SystemBars(lightContent = c.dark)

    Box(Modifier.fillMaxSize()) {
        Column(
            Modifier
                .fillMaxSize()
                .background(c.canvas)
                // Outside the scroll, so the list passes under a clear band rather than the clock.
                .windowInsetsPadding(WindowInsets.statusBars)
                .verticalScroll(rememberScrollState())
                .windowInsetsPadding(WindowInsets.navigationBars)
                .padding(start = 20.dp, end = 20.dp, bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                Modifier
                    .fillMaxWidth()
                    .height(56.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                CircleButton(Lucide.chevronLeft, stringResource(R.string.action_back), onClose)
                Text(stringResource(R.string.score_title), style = SType.section, color = c.fg, modifier = Modifier.weight(1f))
            }
            Text(stringResource(R.string.score_lead), style = SType.lead, color = c.muted)

            val view = ui.view
            when {
                view != null -> ScoreSections(
                    view,
                    onBadge = { openBadge = it.code },
                    onDispute = { disputing = it.id },
                )
                ui.loading || !ui.failed -> ScoreLoading()
                else -> NoticeCard(
                    stringResource(if (state.offline) R.string.score_offline else R.string.score_failed),
                    if (state.offline) NoticeTone.WARNING else NoticeTone.DANGER,
                    icon = if (state.offline) Lucide.cloudOff else Lucide.alertTriangle,
                    trailing = { LinkButton(stringResource(R.string.action_try_again), model::refresh) },
                )
            }
        }

        val achievements = ui.view?.achievements.orEmpty()
        BadgeSheet(achievements.firstOrNull { it.code == openBadge }) { openBadge = null }
        DisputeSheet(
            event = ui.view?.score?.recentEvents?.firstOrNull { it.id == disputing && it.dispute == null },
            onSend = { event, reason, done -> model.dispute(event.id, reason, done) },
            onSent = {
                disputing = null
                onToast(sent)
            },
            onDismiss = { disputing = null },
        )
    }
}

@Composable
private fun ScoreSections(view: DriverScoreViewDto, onBadge: (AchievementDto) -> Unit, onDispute: (ScoreEventDto) -> Unit) {
    val score = view.score
    ScoreHero(score.overall, score.band, score.categories, Modifier.rise(stagger(1)))
    StreakRoad(score.streak, Modifier.rise(stagger(2)))
    if (view.achievements.isNotEmpty()) {
        BadgeGrid(view.achievements, onBadge, Modifier.rise(stagger(3)))
    }
    GroupLabel(stringResource(R.string.score_events_title), Modifier.rise(stagger(4)))
    ScoreEvents(score.recentEvents, onDispute, Modifier.rise(stagger(4)))
}

/** The number, drawn round a three-quarter dial, with its band and the five categories under it. */
@Composable
private fun ScoreHero(overall: Int, band: String, categories: Map<String, Int>, modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    val (bandText, bandInk) = bandLook(band)
    Column(
        modifier
            .fillMaxWidth()
            .card()
            .padding(20.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Box(contentAlignment = Alignment.Center) {
            ScoreDial(overall / 100f, bandInk, size = 184.dp)
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                CountUp(overall, style = SType.figure.copy(fontSize = SType.figure.fontSize * 1.4f), color = c.fg)
                Text(stringResource(R.string.score_out_of), style = SType.caption, color = c.muted)
            }
        }
        Text(
            bandText,
            style = SType.captionStrong,
            color = bandInk,
            modifier = Modifier
                .clip(CircleShape)
                .background(bandInk.copy(alpha = 0.12f))
                .padding(horizontal = 14.dp, vertical = 6.dp),
        )
        if (categories.isNotEmpty()) {
            Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                CATEGORY_ORDER.forEachIndexed { index, (key, label) ->
                    categories[key]?.let { value -> CategoryBar(stringResource(label), value, index) }
                }
            }
        }
    }
}

/** A 270° dial filling to [fraction], its colour the band's. */
@Composable
internal fun ScoreDial(fraction: Float, ink: Color, size: Dp, thickness: Dp = 14.dp) {
    val c = Saarthi.colors
    val reduced = LocalReducedMotion.current
    val target = fraction.coerceIn(0f, 1f)
    val fill = remember { Animatable(if (reduced) target else 0f) }
    LaunchedEffect(target) { if (!reduced) fill.animateTo(target, tween(1_500, 200, Ease.out)) else fill.snapTo(target) }
    Canvas(Modifier.size(size)) {
        val stroke = thickness.toPx()
        val inset = stroke / 2f
        val arc = Size(this.size.width - stroke, this.size.height - stroke)
        drawArc(c.track, 135f, 270f, false, Offset(inset, inset), arc, style = Stroke(stroke, cap = StrokeCap.Round))
        if (fill.value > 0.005f) {
            drawArc(ink.copy(alpha = 0.16f), 135f, 270f * fill.value, false, Offset(inset, inset), arc, style = Stroke(stroke * 1.7f, cap = StrokeCap.Round))
            drawArc(
                Brush.sweepGradient(listOf(ink.copy(alpha = 0.55f), ink, ink.copy(alpha = 0.55f))),
                135f,
                270f * fill.value,
                false,
                Offset(inset, inset),
                arc,
                style = Stroke(stroke, cap = StrokeCap.Round),
            )
        }
    }
}

@Composable
private fun CategoryBar(label: String, value: Int, index: Int) {
    val c = Saarthi.colors
    val reduced = LocalReducedMotion.current
    val target = (value / 100f).coerceIn(0f, 1f)
    val fill = remember { Animatable(if (reduced) target else 0f) }
    LaunchedEffect(target) { if (!reduced) fill.animateTo(target, tween(1_000, 500 + index * 90, Ease.out)) else fill.snapTo(target) }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(label, style = SType.small, color = c.muted)
            Text(value.toString(), style = SType.smallStrong, color = c.fg)
        }
        Box(
            Modifier
                .fillMaxWidth()
                .height(6.dp)
                .clip(CircleShape)
                .background(c.track),
        ) {
            if (fill.value > 0f) {
                Box(
                    Modifier
                        .fillMaxWidth(fill.value)
                        .fillMaxHeight()
                        .clip(CircleShape)
                        .background(c.primary),
                )
            }
        }
    }
}

/** Earned first, then the closest to being earned, three to a row. */
@Composable
private fun BadgeGrid(badges: List<AchievementDto>, onBadge: (AchievementDto) -> Unit, modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    val ordered = remember(badges) { badges.sortedWith(compareByDescending<AchievementDto> { it.earned }.thenByDescending { it.progress }) }
    val earned = badges.count { it.earned }
    Column(
        modifier
            .fillMaxWidth()
            .card()
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(stringResource(R.string.score_badges_title), style = SType.cardTitle, color = c.fg, modifier = Modifier.weight(1f))
            Text(stringResource(R.string.score_badges_count, earned, badges.size), style = SType.small, color = c.muted)
        }
        ordered.chunked(BADGES_PER_ROW).forEachIndexed { row, chunk ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                chunk.forEachIndexed { column, badge ->
                    BadgeTile(badge, row * BADGES_PER_ROW + column, onOpen = { onBadge(badge) }, Modifier.weight(1f))
                }
                repeat(BADGES_PER_ROW - chunk.size) { Box(Modifier.weight(1f)) }
            }
        }
    }
}

@Composable
private fun ScoreLoading() {
    val c = Saarthi.colors
    val label = stringResource(R.string.score_loading)
    Column(Modifier.semantics { contentDescription = label }, verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Column(
            Modifier
                .fillMaxWidth()
                .card()
                .padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Skeleton(Modifier.size(184.dp), color = c.sunken, shine = c.shine, radius = 92.dp)
            repeat(3) { Skeleton(Modifier.fillMaxWidth().height(10.dp), color = c.sunken, shine = c.shine) }
        }
        Skeleton(Modifier.fillMaxWidth().height(200.dp), color = c.sunken, shine = c.shine, radius = 20.dp)
    }
}

/** The band's words and colour; the band itself is the server's (`scoreBand` in `@saarthi/shared`). */
@Composable
internal fun bandLook(band: String): Pair<String, Color> {
    val c = Saarthi.colors
    return when (band) {
        "EXCELLENT" -> stringResource(R.string.score_band_excellent) to c.success
        "GOOD" -> stringResource(R.string.score_band_good) to c.primary
        "FAIR" -> stringResource(R.string.score_band_fair) to c.warning
        else -> stringResource(R.string.score_band_at_risk) to c.danger
    }
}

private val CATEGORY_ORDER = listOf(
    "SAFETY" to R.string.score_category_safety,
    "RELIABILITY" to R.string.score_category_reliability,
    "TIMELINESS" to R.string.score_category_timeliness,
    "COMPLIANCE" to R.string.score_category_compliance,
    "VEHICLE_CARE" to R.string.score_category_vehicle_care,
)

private const val BADGES_PER_ROW = 3
