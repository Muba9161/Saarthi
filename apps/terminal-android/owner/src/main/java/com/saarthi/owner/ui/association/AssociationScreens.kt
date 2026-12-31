package com.saarthi.owner.ui.association

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.saarthi.design.GroupLabel
import com.saarthi.design.HeroCard
import com.saarthi.design.IconWell
import com.saarthi.design.InfoRow
import com.saarthi.design.LinkButton
import com.saarthi.design.Lucide
import com.saarthi.design.NoticeCard
import com.saarthi.design.NoticeTone
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.SaarthiButton
import com.saarthi.design.StatCard
import com.saarthi.design.StatRow
import com.saarthi.design.card
import com.saarthi.design.pressable
import com.saarthi.design.rise
import com.saarthi.design.stagger
import com.saarthi.design.tabBarClearance
import com.saarthi.design.vehiclePicture
import com.saarthi.owner.OwnerApp
import com.saarthi.owner.R
import com.saarthi.owner.data.SessionStore
import com.saarthi.owner.network.AssociationApi
import com.saarthi.owner.network.SosApi
import com.saarthi.owner.ui.common.FailedCard
import com.saarthi.owner.ui.common.Loadable
import com.saarthi.owner.ui.common.SkeletonCards
import com.saarthi.owner.ui.common.Words
import com.saarthi.owner.ui.common.headerClearance
import com.saarthi.owner.ui.common.readable
import com.saarthi.owner.ui.jobs.Pill
import com.saarthi.owner.ui.news.HeadlinesCard
import com.saarthi.owner.ui.shell.LocalNavigator
import com.saarthi.owner.ui.shell.ShellActions
import com.saarthi.owner.ui.shell.TabHeader
import com.saarthi.owner.ui.shell.TabSpec
import com.saarthi.owner.ui.shell.alertsTab
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

private const val REFRESH_MS = 20_000L

/** An association's tabs: Home and SOS. */
fun associationTabs(app: OwnerApp, account: SessionStore.Account): List<TabSpec> = listOf(
    TabSpec(
        key = "home",
        label = Words.get(R.string.ui_association_tab_home),
        icon = Lucide.home,
        header = TabHeader(account.organizationName, Words.get(R.string.ui_association_namaste, account.firstName)),
        content = { actions -> AssociationHomeScreen(app, account, actions) },
    ),
    TabSpec(
        key = "sos",
        label = Words.get(R.string.ui_association_sos),
        icon = Lucide.siren,
        header = TabHeader(Words.get(R.string.ui_association_members_on_road), Words.get(R.string.ui_association_sos)),
        content = { AssociationAlertsScreen(app, account) },
    ),
    alertsTab(app),
)

/** The association, its alerts and the day's numbers, read together. */
data class AssociationBook(
    val association: AssociationApi.Association?,
    val overview: AssociationApi.Overview?,
    val alerts: List<AssociationApi.Alert>,
) {
    val open: List<AssociationApi.Alert> get() = alerts.filter { it.open }.sortedBy { it.ageMinutes }
}

class AssociationModel(private val association: AssociationApi) : ViewModel() {
    private val _state = MutableStateFlow<Loadable<AssociationBook>>(Loadable.Loading)
    val state: StateFlow<Loadable<AssociationBook>> = _state.asStateFlow()

    init {
        refresh()
    }

    fun refresh(silent: Boolean = false) {
        if (!silent) _state.value = Loadable.Loading
        // A silent re-read that loses the profile keeps the last one, so a blip
        // never turns "Alerts paused" into "All quiet" for twenty seconds.
        val previous = (_state.value as? Loadable.Ready)?.value
        viewModelScope.launch {
            _state.value = try {
                coroutineScope {
                    val me = async { runCatching { association.me() }.getOrNull() ?: previous?.association }
                    val overview = async { runCatching { association.overview() }.getOrNull() ?: previous?.overview }
                    val alerts = async { association.alerts() }
                    Loadable.Ready(AssociationBook(me.await(), overview.await(), alerts.await()))
                }
            } catch (error: Exception) {
                if (silent && _state.value is Loadable.Ready) return@launch
                Loadable.Failed(error.readable())
            }
        }
    }
}

/**
 * Re-reads the desk on a slow clock while the calling screen is shown. Silent,
 * so a refresh never swaps the list for skeletons; a failed one keeps what is
 * on screen.
 */
@Composable
private fun RefreshWhileShown(model: AssociationModel) {
    LaunchedEffect(model) {
        while (true) {
            delay(REFRESH_MS)
            model.refresh(silent = true)
        }
    }
}

/** Why this desk receives no new alerts, as the web dashboard's desk status says it. */
private enum class DeskHold(@StringRes val pill: Int, @StringRes val explanation: Int, val icon: String) {
    UNVERIFIED(
        R.string.ui_association_hold_unverified,
        R.string.ui_association_hold_unverified_explanation,
        Lucide.shield,
    ),
    PAUSED(
        R.string.ui_association_hold_paused,
        R.string.ui_association_hold_paused_explanation,
        Lucide.pause,
    ),
}

/** Verification is asked first, as on the web: a paused, unverified desk is still unverified. */
private fun AssociationApi.Association.hold(): DeskHold? = when {
    unverified -> DeskHold.UNVERIFIED
    !acceptingAlerts -> DeskHold.PAUSED
    else -> null
}

/**
 * The association's home — the design's Association · Home: a member who
 * needs help first, then the association's numbers and recent alerts.
 */
@Composable
fun AssociationHomeScreen(app: OwnerApp, account: SessionStore.Account, actions: ShellActions) {
    val model = viewModel { AssociationModel(app.association) }
    val state by model.state.collectAsStateWithLifecycle()
    val navigator = LocalNavigator.current
    val c = Saarthi.colors

    RefreshWhileShown(model)

    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(start = 22.dp, end = 22.dp, top = headerClearance(), bottom = tabBarClearance()),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        when (val shown = state) {
            Loadable.Loading -> SkeletonCards()
            is Loadable.Failed -> FailedCard(shown.message, { model.refresh() })
            is Loadable.Ready -> {
                val book = shown.value
                val urgent = book.open.firstOrNull()
                val hold = book.association?.hold()
                if (urgent != null) {
                    MemberNeedsHelp(urgent, Modifier.rise()) {
                        navigator.push("respond-${urgent.id}") { RespondScreen(app, account, urgent) { model.refresh(silent = true) } }
                    }
                } else {
                    // "All quiet" only from a desk that can hear: an unverified or paused one would be quiet anyway.
                    HeroCard(
                        figure = stringResource(hold?.pill ?: R.string.ui_association_all_quiet),
                        figureStyle = SType.title,
                        line = listOfNotNull(
                            stringResource(R.string.ui_association_covering),
                            (book.association?.coverageAreas?.firstOrNull()?.label ?: book.association?.district)?.ifBlank { null },
                        ).joinToString(" "),
                        picture = vehiclePicture("TRUCK"),
                        modifier = Modifier.rise(),
                    )
                }

                // Said even with an SOS above: the alerts already here still need answering, new ones will not come.
                hold?.let { NoticeCard(stringResource(it.explanation), NoticeTone.WARNING, Modifier.rise(stagger(1)), icon = it.icon) }

                // The headlines under the desk's own state, as on the web.
                HeadlinesCard(app, Modifier.rise(stagger(1)))

                StatRow(Modifier.rise(stagger(1))) {
                    val resolvedToday = book.overview?.resolvedToday ?: 0
                    val open = book.overview?.open ?: book.open.size
                    StatCard(stringResource(R.string.ui_association_figure_members), "%,d".format(book.association?.memberTruckCount ?: 0), stringResource(R.string.ui_association_figure_trucks))
                    StatCard(stringResource(R.string.ui_association_figure_going), "${book.overview?.responding ?: 0}", stringResource(R.string.ui_association_figure_right_now))
                    StatCard(
                        stringResource(R.string.ui_association_figure_open_sos),
                        "$open",
                        pluralStringResource(R.plurals.ui_association_closed_today, resolvedToday, resolvedToday),
                        highlighted = open > 0,
                        onClick = { actions.selectTab("sos") },
                    )
                }

                Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.ui_association_on_the_roads), style = SType.section, color = c.fg, modifier = Modifier.weight(1f))
                    LinkButton(stringResource(R.string.ui_association_all_alerts), { actions.selectTab("sos") }, style = SType.smallStrong)
                }
                if (book.alerts.isEmpty()) {
                    Text(stringResource(R.string.ui_association_no_sos), style = SType.small, color = c.muted)
                }
                book.alerts.sortedBy { if (it.open) 0 else 1 }.take(4).forEach { alert ->
                    AlertRow(alert) { navigator.push("respond-${alert.id}") { RespondScreen(app, account, alert) { model.refresh(silent = true) } } }
                }
                book.association?.stats?.avgResponseMinutes?.let {
                    Text(stringResource(R.string.ui_association_avg_response, "%.0f".format(it.coerceAtLeast(1.0))), style = SType.caption, color = c.subtle)
                }
            }
        }
    }
}

/** Every alert, open ones first. */
@Composable
fun AssociationAlertsScreen(app: OwnerApp, account: SessionStore.Account) {
    val model = viewModel { AssociationModel(app.association) }
    val state by model.state.collectAsStateWithLifecycle()
    val navigator = LocalNavigator.current
    val c = Saarthi.colors
    val top = headerClearance()

    // The same model and clock as Home, so a new SOS shows up here without leaving the tab.
    RefreshWhileShown(model)

    val bottom = tabBarClearance()
    when (val shown = state) {
        Loadable.Loading -> SkeletonCards(modifier = Modifier.padding(start = 22.dp, end = 22.dp, top = top))
        is Loadable.Failed -> FailedCard(shown.message, { model.refresh() }, Modifier.padding(start = 22.dp, end = 22.dp, top = top))
        is Loadable.Ready -> {
            val (open, closed) = shown.value.alerts.partition { it.open }
            LazyColumn(
                Modifier.fillMaxSize(),
                contentPadding = PaddingValues(start = 22.dp, end = 22.dp, top = top, bottom = bottom),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (open.isEmpty() && closed.isEmpty()) item { Text(stringResource(R.string.ui_association_no_alerts), style = SType.small, color = c.muted) }
                if (open.isNotEmpty()) item { GroupLabel(stringResource(R.string.ui_association_needs_responder)) }
                items(open, key = { it.id }) { alert ->
                    AlertRow(alert) { navigator.push("respond-${alert.id}") { RespondScreen(app, account, alert) { model.refresh(silent = true) } } }
                }
                if (closed.isNotEmpty()) item { GroupLabel(stringResource(R.string.ui_association_group_earlier)) }
                items(closed, key = { it.id }) { alert ->
                    AlertRow(alert) { navigator.push("respond-${alert.id}") { RespondScreen(app, account, alert) { model.refresh(silent = true) } } }
                }
            }
        }
    }
}

@Composable
internal fun AlertRow(alert: AssociationApi.Alert, onOpen: () -> Unit) {
    val c = Saarthi.colors
    Row(
        Modifier
            .fillMaxWidth()
            .card(radius = 26.dp, ring = if (alert.open) c.dangerRing else c.ring)
            .pressable(scale = 0.98f, onClick = onOpen)
            .padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        IconWell(
            if (alert.open) Lucide.siren else Lucide.check,
            well = if (alert.open) c.dangerSoft else c.successSoft,
            ink = if (alert.open) c.danger else c.success,
            size = 44.dp,
            radius = 14.dp,
        )
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(
                "${SosApi.typeWord(alert.incidentType)} · ${alert.address?.substringBefore(',') ?: alert.reference}",
                style = SType.bodyStrong,
                color = c.fg,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                // How far and how long ago lead: they decide who goes, and a long name must not push them off.
                listOfNotNull(alert.distanceKm?.let { stringResource(R.string.common_distance_km, "%.1f".format(it)) }, ageWords(alert.ageMinutes), alert.fleetName).joinToString(" · "),
                style = SType.caption,
                color = c.muted,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        if (alert.open) {
            Pill(
                if (alert.responderCount > 0) {
                    pluralStringResource(R.plurals.ui_association_going_count, alert.responderCount, alert.responderCount)
                } else {
                    stringResource(R.string.ui_association_no_one_yet)
                },
                c.dangerBg,
                c.danger,
            )
        }
    }
}

internal fun ageWords(minutes: Long): String = when {
    minutes < 1 -> Words.get(R.string.ui_association_age_just_now)
    minutes < 60 -> Words.get(R.string.ui_association_age_minutes, minutes)
    minutes < 60 * 24 -> Words.get(R.string.ui_association_age_hours, minutes / 60)
    else -> Words.get(R.string.ui_association_age_days, minutes / (60 * 24))
}

/** The one thing an association is for: somebody nearby is waiting, and the way to them. */
@Composable
private fun MemberNeedsHelp(alert: AssociationApi.Alert, modifier: Modifier, onRespond: () -> Unit) {
    val c = Saarthi.colors
    Column(modifier.fillMaxWidth().card(ring = c.danger).padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        InfoRow(
            Lucide.siren,
            stringResource(R.string.ui_association_member_needs_help),
            listOfNotNull(
                alert.distanceKm?.let { stringResource(R.string.ui_association_sos_km_away, "%.1f".format(it)) } ?: stringResource(R.string.ui_association_sos),
                alert.address?.substringBefore(',')?.ifBlank { null },
            ).joinToString(", "),
            ink = c.danger,
        )
        SaarthiButton(stringResource(R.string.ui_association_respond), onRespond, height = 52.dp)
    }
}
