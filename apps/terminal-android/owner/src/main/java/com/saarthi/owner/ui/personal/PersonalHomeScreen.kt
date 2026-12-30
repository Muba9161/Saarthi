package com.saarthi.owner.ui.personal

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.saarthi.design.Brand
import com.saarthi.design.ChoiceChip
import com.saarthi.design.HeroCard
import com.saarthi.design.HeroWord
import com.saarthi.design.IconWell
import com.saarthi.design.LineIcon
import com.saarthi.design.Lucide
import com.saarthi.design.QuickCircle
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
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
import com.saarthi.owner.network.PapersApi
import com.saarthi.owner.network.SharingApi
import com.saarthi.owner.network.VehiclesApi
import com.saarthi.owner.ui.common.FailedCard
import com.saarthi.owner.ui.common.Loadable
import com.saarthi.owner.ui.common.SkeletonCards
import com.saarthi.owner.ui.common.ago
import com.saarthi.owner.ui.common.formatPlate
import com.saarthi.owner.ui.common.headerClearance
import com.saarthi.owner.ui.common.isNow
import com.saarthi.owner.ui.common.readable
import com.saarthi.owner.ui.drive.DriveCard
import com.saarthi.owner.ui.festive.FestiveGreeting
import com.saarthi.owner.ui.fleet.FleetListModel
import com.saarthi.owner.ui.fleet.VehicleLiveScreen
import com.saarthi.owner.ui.news.HeadlinesCard
import com.saarthi.owner.ui.papers.INSURANCE_FOLDER
import com.saarthi.owner.ui.papers.daysLeft
import com.saarthi.owner.ui.papers.standing
import com.saarthi.owner.ui.rides.LiveRidesOnHome
import com.saarthi.owner.ui.rides.RideAlongCard
import com.saarthi.owner.ui.sharing.InvitationsOnHome
import com.saarthi.owner.ui.sharing.SharingScreen
import com.saarthi.owner.ui.shell.LocalAppDoors
import com.saarthi.owner.ui.shell.LocalNavigator
import com.saarthi.owner.ui.shell.ShellActions
import kotlinx.coroutines.delay

private const val REFRESH_MS = 30_000L

/** The platform's "expiring soon" window: thirty days, as the web colours it. */
private const val DUE_SOON_DAYS = 30

/**
 * Home for somebody running their own vehicles — the design's Personal · Home.
 *
 * One vehicle at a time: where it is, its papers, and the people it is
 * shared with.
 */
@Composable
fun PersonalHomeScreen(app: OwnerApp, account: SessionStore.Account, actions: ShellActions) {
    val model = viewModel { FleetListModel(app.vehicles, app.drivers, account) }
    val state by model.state.collectAsStateWithLifecycle()
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    // The tiles say "loading" or "could not load" rather than a misleading "None".
    var wallet by remember { mutableStateOf<Loadable<PapersApi.Wallet>>(Loadable.Loading) }
    var shares by remember { mutableStateOf<List<SharingApi.Share>>(emptyList()) }
    val navigator = LocalNavigator.current
    val c = Saarthi.colors

    LaunchedEffect(Unit) {
        while (true) {
            delay(REFRESH_MS)
            model.refresh(silent = true)
        }
    }

    val vehicles = (state as? Loadable.Ready)?.value?.vehicles.orEmpty()
    val vehicle = vehicles.firstOrNull { it.id == picked } ?: vehicles.firstOrNull()
    LaunchedEffect(vehicle?.id) {
        val id = vehicle?.id ?: return@LaunchedEffect
        wallet = Loadable.Loading
        wallet = try {
            Loadable.Ready(app.papers.wallet(id))
        } catch (failure: Exception) {
            Loadable.Failed(failure.readable())
        }
        shares = runCatching { app.sharing.shares(id) }.getOrDefault(emptyList())
    }

    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(start = 22.dp, end = 22.dp, top = headerClearance(), bottom = tabBarClearance()),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        FestiveGreeting(app, Modifier.rise())
        HeadlinesCard(app, Modifier.rise(stagger(1)))
        when (val shown = state) {
            Loadable.Loading -> SkeletonCards()
            is Loadable.Failed -> FailedCard(shown.message, { model.refresh() })
            is Loadable.Ready -> {
                LiveRidesOnHome(app, Modifier.rise(), hideOwn = LocalAppDoors.current.sharingRide)
                InvitationsOnHome(app, account, Modifier.rise())
                DriveCard(app, account, Modifier.rise())
                RideAlongCard(Modifier.rise())
                if (vehicle == null) {
                    Text(stringResource(R.string.fleet_personal_no_vehicle), style = SType.body, color = c.muted)
                    return@Column
                }
                if (vehicles.size > 1) {
                    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).rise(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        vehicles.forEach { each ->
                            ChoiceChip(
                                "${each.typeLabel.ifBlank { stringResource(R.string.fleet_personal_vehicle) }} · ${each.registrationNumber.takeLast(6).let(::formatPlate)}",
                                selected = each.id == vehicle.id,
                                onClick = { picked = each.id },
                            )
                        }
                    }
                }
                WhereItIs(vehicle, Modifier.rise(stagger(1))) {
                    navigator.push("vehicle-map-${vehicle.id}") { VehicleLiveScreen(app, vehicle.id) }
                }

                // From the wallet, so a date the RTO register holds counts as much as a scan.
                val held = (wallet as? Loadable.Ready)?.value
                val unreadable = wallet is Loadable.Failed
                val insuranceDays = held?.folders?.firstOrNull { it.id == INSURANCE_FOLDER }?.let { held.daysLeft(it) }
                val standing = held?.standing()
                StatRow(Modifier.rise(stagger(2))) {
                    StatCard(
                        label = stringResource(R.string.fleet_personal_insurance),
                        value = insuranceDays?.let { if (it < 0) stringResource(R.string.fleet_personal_expired) else pluralStringResource(R.plurals.fleet_personal_days, it, it) } ?: "–",
                        line = when {
                            unreadable -> stringResource(R.string.fleet_personal_could_not_load)
                            held == null -> stringResource(R.string.fleet_personal_loading)
                            insuranceDays == null -> stringResource(R.string.fleet_personal_not_on_file)
                            else -> stringResource(R.string.fleet_personal_left)
                        },
                        highlighted = (insuranceDays ?: Int.MAX_VALUE) <= DUE_SOON_DAYS,
                        onClick = { actions.selectTab("papers") },
                    )
                    StatCard(
                        label = stringResource(R.string.fleet_personal_papers),
                        // Nothing on file is not "all set": there is simply nothing to check yet.
                        value = when {
                            standing == null -> "–"
                            standing.onFile == 0 -> stringResource(R.string.fleet_personal_none)
                            standing.attention == 0 -> stringResource(R.string.fleet_personal_all_set)
                            else -> stringResource(R.string.fleet_personal_due, standing.attention)
                        },
                        line = when {
                            unreadable -> stringResource(R.string.fleet_personal_could_not_load)
                            standing == null -> stringResource(R.string.fleet_personal_loading)
                            else -> stringResource(R.string.fleet_personal_on_file, standing.onFile)
                        },
                        onClick = { actions.selectTab("papers") },
                    )
                    StatCard(
                        label = stringResource(R.string.fleet_personal_odometer),
                        value = vehicle.odometerKm?.let { "%,d".format(it.toLong()) } ?: "–",
                        line = stringResource(R.string.fleet_personal_km),
                    )
                }

                Text(stringResource(R.string.fleet_personal_quick_actions), style = SType.section, color = c.fg, modifier = Modifier.padding(top = 6.dp))
                Row(Modifier.fillMaxWidth().rise(stagger(3)), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    QuickCircle(Lucide.map, stringResource(R.string.fleet_personal_map)) { actions.selectTab("map") }
                    QuickCircle(Lucide.fileText, stringResource(R.string.fleet_personal_papers)) { actions.selectTab("papers") }
                    QuickCircle(Lucide.users, stringResource(R.string.fleet_personal_sharing)) {
                        navigator.push("sharing-${vehicle.id}") { SharingScreen(app, vehicle) }
                    }
                }
                if (shares.isNotEmpty()) {
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .card(radius = 26.dp)
                            .pressable(scale = 0.98f) { navigator.push("sharing-${vehicle.id}") { SharingScreen(app, vehicle) } }
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        IconWell(Lucide.users, well = c.successSoft, ink = c.success, size = 36.dp, shape = CircleShape, iconSize = 16.dp)
                        Text(pluralStringResource(R.plurals.fleet_personal_shared_with, shares.size, shares.size), style = SType.bodyStrong, color = c.fg, modifier = Modifier.weight(1f))
                        LineIcon(Lucide.chevronRight, size = 16.dp, color = c.subtle)
                    }
                }
            }
        }
    }
}

/** "Where it is": the plate, whether it is moving, and the way to find it. */
@Composable
private fun WhereItIs(vehicle: VehiclesApi.Vehicle, modifier: Modifier, onFind: () -> Unit) {
    val motion = vehicle.motion()
    val (word, dot) = when (motion) {
        VehiclesApi.Motion.MOVING -> stringResource(R.string.fleet_personal_moving) to Brand.live
        VehiclesApi.Motion.IDLE, VehiclesApi.Motion.SERVICE -> stringResource(R.string.fleet_personal_parked) to Brand.saffronSoft
        VehiclesApi.Motion.OFFLINE -> stringResource(R.string.fleet_personal_not_reporting) to Color(0xFFA3A5A9)
    }
    val model = listOfNotNull(vehicle.manufacturer, vehicle.model).joinToString(" ").ifBlank { vehicle.typeLabel }
    HeroCard(
        figure = formatPlate(vehicle.registrationNumber),
        figureStyle = SType.plate(28.sp, 0.02.em),
        line = model.ifBlank { stringResource(R.string.fleet_personal_vehicle) },
        foot = vehicle.lastLocation?.recordedAt?.let { at ->
            if (isNow(at)) stringResource(R.string.fleet_personal_reporting_now) else stringResource(R.string.fleet_personal_last_seen, ago(at))
        } ?: stringResource(R.string.fleet_personal_no_position),
        picture = vehiclePicture(vehicle.artType),
        description = stringResource(R.string.fleet_personal_where_it_is),
        onClick = onFind,
        modifier = modifier,
        corner = { HeroWord(word, dot, live = motion == VehiclesApi.Motion.MOVING) },
    )
}
