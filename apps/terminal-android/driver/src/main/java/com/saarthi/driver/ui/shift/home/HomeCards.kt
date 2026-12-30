package com.saarthi.driver.ui.shift.home

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.saarthi.core.domain.DrivingHours
import com.saarthi.core.domain.PumpPrice
import com.saarthi.core.domain.TerminalState
import com.saarthi.core.ui.TerminalViewModel
import com.saarthi.design.Brand
import com.saarthi.design.Ease
import com.saarthi.design.Eyebrow
import com.saarthi.design.HeroCard
import com.saarthi.design.HeroWord
import com.saarthi.design.IconWell
import com.saarthi.design.InfoRow
import com.saarthi.design.Lucide
import com.saarthi.design.QuickCircle
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.SaarthiButton
import com.saarthi.design.SaarthiCard
import com.saarthi.design.SlideToAct
import com.saarthi.design.StatusPill
import com.saarthi.design.card
import com.saarthi.design.rememberLoop
import com.saarthi.design.vehiclePicture
import com.saarthi.driver.R
import com.saarthi.driver.ui.shift.driverWord
import com.saarthi.driver.ui.shift.papers.FolderStatus
import com.saarthi.driver.ui.shift.papers.PapersViewModel
import com.saarthi.driver.ui.shift.papers.displayName
import com.saarthi.driver.ui.shift.papers.prettyDate
import com.saarthi.driver.ui.shift.papers.vehicleStanding

/**
 * The driver's own day on the vehicle they are in: hours at the wheel, the
 * vehicle and its plate, and whether the fleet can see it. The whole card
 * opens the map.
 */
@Composable
internal fun TrackingCard(
    plate: String,
    vehicleType: String?,
    hours: DrivingHours.State,
    live: Boolean,
    onOpenMap: () -> Unit,
    modifier: Modifier = Modifier,
) {
    HeroCard(
        figure = DrivingHours.format(hours.todayMs),
        line = stringResource(R.string.stat_at_wheel_today),
        foot = plate.ifBlank { null },
        picture = vehiclePicture(vehicleType),
        description = stringResource(R.string.home_open_map),
        onClick = onOpenMap,
        modifier = modifier,
        corner = {
            HeroWord(
                stringResource(if (live) R.string.home_live else R.string.reporting_not_yet),
                dot = if (live) Brand.live else Brand.saffronSoft,
                live = live,
            )
        },
    )
}

/** The vehicle's papers, today's fuel price and the driver's own score, one row each. */
@Composable
internal fun DayRows(
    cockpit: TerminalViewModel,
    fuelType: String?,
    papers: PapersViewModel.Ui,
    actions: HomeActions,
    modifier: Modifier = Modifier,
) {
    val c = Saarthi.colors
    val price by cockpit.fuelPrice.collectAsState()
    val paperFigure = papersFigure(papers)

    val fuel = PumpPrice.shownFor(fuelType).firstOrNull()
    val rate = when (fuel) {
        PumpPrice.Fuel.DIESEL -> price?.diesel
        PumpPrice.Fuel.PETROL -> price?.petrol
        PumpPrice.Fuel.CNG -> price?.cng
        null -> null
    }
    val fuelLabel = stringResource(
        when (fuel) {
            PumpPrice.Fuel.DIESEL -> R.string.fuel_diesel
            PumpPrice.Fuel.PETROL -> R.string.fuel_petrol
            PumpPrice.Fuel.CNG -> R.string.fuel_cng
            null -> R.string.stat_fuel
        },
    )
    // A town nobody prices on its own is shown its state's average, and says so.
    val place = price?.let {
        if (it.scope == "STATE") stringResource(R.string.rate_state_average, it.city) else it.city
    }.orEmpty()
    val fuelSub = when {
        fuel == null -> stringResource(R.string.rate_electric)
        price == null -> stringResource(R.string.rate_loading)
        rate == null -> stringResource(R.string.rate_none_here, place)
        PumpPrice.unitOf(fuel) == PumpPrice.Unit.KILOGRAM -> stringResource(R.string.rate_per_kg, place)
        else -> stringResource(R.string.rate_per_litre, place)
    }

    Column(modifier.fillMaxWidth().card().padding(horizontal = 16.dp, vertical = 4.dp)) {
        InfoRow(
            Lucide.fileText,
            stringResource(R.string.tab_papers),
            paperFigure.sub,
            end = paperFigure.value,
            endColor = paperFigure.tone,
            divider = true,
            onClick = actions.openPapers,
        )
        InfoRow(Lucide.fuel, fuelLabel, fuelSub, end = rate?.let { "₹%.2f".format(it) } ?: "–", divider = true)
        InfoRow(Lucide.shieldCheck, stringResource(R.string.score_title), stringResource(R.string.home_score_line), ink = c.success, onClick = actions.openScore)
    }
}

/** What the papers tile says, and in which colour. */
private data class PapersFigure(val value: String, val sub: String, val tone: Color)

/**
 * The worst news about the vehicle's papers, or the next one due.
 *
 * Read from the same wallet the Papers tab keeps on the phone, so the tile has
 * an answer offline too once the wallet has been fetched once.
 */
@Composable
private fun papersFigure(papers: PapersViewModel.Ui): PapersFigure {
    val c = Saarthi.colors
    val wallet = papers.wallet
        ?: return PapersFigure(
            "–",
            stringResource(if (papers.problem != null) R.string.papers_tile_failed else R.string.papers_tile_checking),
            c.fg,
        )
    val standing = wallet.vehicleStanding()
    val status = standing.status ?: return PapersFigure("–", stringResource(R.string.papers_tile_none), c.fg)
    val names = standing.folders.map { it.displayName() }.joinToString(", ")
    return when (status) {
        FolderStatus.EXPIRED, FolderStatus.REJECTED -> PapersFigure(stringResource(status.word), names, c.danger)
        FolderStatus.EXPIRING_SOON, FolderStatus.MISSING -> PapersFigure(stringResource(status.word), names, c.warning)
        FolderStatus.VALID, FolderStatus.ON_FILE, FolderStatus.OPTIONAL -> {
            val due = standing.nextDue
            val sub = due?.let { folder ->
                prettyDate(folder.registerValidUntil)?.let { date ->
                    stringResource(R.string.papers_tile_next_due, folder.displayName(), date)
                }
            } ?: pluralStringResource(R.plurals.papers_tile_on_file, standing.onFile, standing.onFile)
            PapersFigure(stringResource(R.string.papers_tile_all_valid), sub, c.success)
        }
    }
}

/**
 * The job the fleet gave this vehicle.
 *
 * Where before how far; the route offered, never taken — pressing the button
 * draws it and stops; and a planned distance always says it is a plan.
 */
@Composable
internal fun DispatchSection(
    cockpit: TerminalViewModel,
    onRouted: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = Saarthi.colors
    val trip by cockpit.dispatch.collectAsState()
    val navigation by cockpit.navigation.collectAsState()
    val busy by cockpit.busy.collectAsState()
    val job = trip ?: return
    var problem by remember { mutableStateOf<String?>(null) }
    val noRoute = stringResource(R.string.dispatch_no_route)
    val planned = job.plannedDistanceKm

    Column(modifier, verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(
            Modifier
                .fillMaxWidth()
                .padding(top = 10.dp),
            verticalAlignment = Alignment.Bottom,
        ) {
            Text(stringResource(R.string.dispatch_title), style = SType.section, color = c.fg, modifier = Modifier.weight(1f))
            if (job.reference.isNotBlank()) {
                Text(job.reference, style = SType.mono(13.sp), color = c.muted)
            }
        }
        // First, because it is the one thing on this card waiting for the driver.
        if (job.reachedUnconfirmed) ArrivalPrompt(job, cockpit)
        SaarthiCard(padding = androidx.compose.foundation.layout.PaddingValues(20.dp), spacing = 16.dp) {
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                RouteMarkers(Modifier.padding(top = 4.dp))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(20.dp)) {
                    if (job.originAddress.isNotBlank()) {
                        Column {
                            Eyebrow(stringResource(R.string.dispatch_from))
                            Text(job.originAddress, style = SType.rowTitle, color = c.fg, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                    }
                    Column {
                        Eyebrow(stringResource(R.string.dispatch_to))
                        Text(
                            job.destinationAddress.ifBlank { stringResource(R.string.dispatch_no_destination) },
                            style = SType.cardTitle.copy(fontSize = 17.sp, letterSpacing = (-0.01).em),
                            color = c.fg,
                            maxLines = 3,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                StatusPill(
                    stringResource(if (job.underway) R.string.trip_in_progress else R.string.trip_assigned),
                    background = if (job.underway) c.successBg else c.warningBg,
                    ink = if (job.underway) c.success else c.warning,
                    dot = false,
                )
            }
            Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                FactBox(
                    stringResource(if (job.underway) R.string.dispatch_distance else R.string.dispatch_distance_planned),
                    (if (job.underway) job.actualDistanceKm else planned)?.let { "%,.0f km".format(it) } ?: "–",
                    Modifier.weight(1f).fillMaxHeight(),
                )
                FactBox(
                    stringResource(R.string.dispatch_stops),
                    job.stops.size.takeIf { it > 0 }?.toString() ?: "–",
                    Modifier.weight(1f).fillMaxHeight(),
                )
            }
            job.notes?.takeIf { it.isNotBlank() }?.let { note ->
                Text(
                    buildFleetNote(
                        stringResource(if (job.driverCreated) R.string.dispatch_your_note else R.string.dispatch_from_fleet),
                        note,
                        c.primary,
                    ),
                    style = SType.body,
                    color = c.fg,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(c.primaryWash)
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                )
            }
            if (!job.assignedToSignedInDriver) {
                Text(stringResource(R.string.dispatch_other_driver), style = SType.small, color = c.warning)
            }
            problem?.let { Text(it, style = SType.small, color = c.warning) }
            // A route already on the map is the answer to this button.
            if (!navigation.active) {
                SaarthiButton(
                    stringResource(R.string.dispatch_show_way),
                    {
                        problem = null
                        cockpit.navigateToDispatch { worked -> if (worked) onRouted() else problem = noRoute }
                    },
                    busy = busy,
                    busyText = stringResource(R.string.dispatch_routing),
                    leading = Lucide.navigation,
                )
            }
        }
    }
}

private fun buildFleetNote(label: String, note: String, accent: Color) =
    androidx.compose.ui.text.buildAnnotatedString {
        pushStyle(
            androidx.compose.ui.text.SpanStyle(
                color = accent,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                letterSpacing = 0.08.em,
            ),
        )
        append(label.uppercase())
        append(" · ")
        pop()
        append(note)
    }

/** Origin ring, dashed line, destination square — the design's route rail. */
@Composable
private fun RouteMarkers(modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    Column(modifier.width(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
            Modifier
                .size(12.dp)
                .clip(CircleShape)
                .background(c.card)
                .border(3.dp, c.primary, CircleShape),
        )
        Canvas(
            Modifier
                .padding(vertical = 6.dp)
                .width(2.dp)
                .heightIn(min = 42.dp)
                .height(52.dp),
        ) {
            drawLine(
                c.borderStrong,
                Offset(size.width / 2, 0f),
                Offset(size.width / 2, size.height),
                size.width,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 5.dp.toPx())),
            )
        }
        Box(
            Modifier
                .size(12.dp)
                .clip(RoundedCornerShape(4.dp))
                .background(Brand.saffron),
        )
    }
}

@Composable
internal fun FactBox(label: String, value: String, modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    Column(
        modifier
            .clip(RoundedCornerShape(14.dp))
            .background(c.sunken)
            .padding(12.dp),
    ) {
        Eyebrow(label)
        Text(value, style = SType.bodyStrong.copy(fontSize = 16.sp), color = c.fg, modifier = Modifier.padding(top = 2.dp))
    }
}

/** Nearby, the safety check, notices and an expense slip: four round buttons. */
@Composable
internal fun QuickActions(
    checkOutstanding: Boolean,
    unread: Int,
    actions: HomeActions,
    modifier: Modifier = Modifier,
) {
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        QuickCircle(Lucide.mapPin, stringResource(R.string.home_action_nearby), onClick = actions.openNearby)
        QuickCircle(Lucide.shieldCheck, stringResource(R.string.home_action_check), onClick = if (checkOutstanding) actions.openCheck else actions.checkNotNeeded)
        QuickCircle(Lucide.bell, stringResource(R.string.home_action_notices), count = unread, onClick = actions.openNotices)
        QuickCircle(Lucide.camera, stringResource(R.string.home_action_expense), onClick = actions.openExpense)
    }
}

/**
 * The one thing to do next, and it takes a deliberate gesture when it moves
 * a truck: the safety check, "slide to start", or "slide to open the live view".
 */
@Composable
internal fun NextStepCard(state: TerminalState, actions: HomeActions, modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    SaarthiCard(modifier, padding = androidx.compose.foundation.layout.PaddingValues(20.dp), spacing = 12.dp) {
        when {
            state.checklistOutstanding -> {
                StepTitle(Lucide.shield, c.warningSoft, c.warning, stringResource(R.string.before_drive_title))
                Text(stringResource(R.string.before_drive_body), style = SType.body, color = c.muted)
                Box(Modifier.shine(Color.White.copy(alpha = 0.22f))) {
                    SaarthiButton(stringResource(R.string.home_start_check), actions.openCheck)
                }
            }
            state == TerminalState.READY -> {
                StepTitle(Lucide.check, c.successSoft, c.success, stringResource(R.string.home_ready_title))
                Text(stringResource(R.string.home_ready_body), style = SType.body, color = c.muted)
                SlideToAct(stringResource(R.string.slide_start_trip), actions.startTrip)
            }
            state == TerminalState.TRIP_ACTIVE -> {
                StepTitle(Lucide.arrowRight, c.successSoft, c.success, stringResource(R.string.home_active_title))
                Text(stringResource(R.string.home_active_body), style = SType.body, color = c.muted)
                SlideToAct(stringResource(R.string.slide_open_live), actions.openMap)
            }
            else -> {
                Eyebrow(stringResource(R.string.home_next_step))
                Text(state.driverWord(), style = SType.cardTitle.copy(fontSize = 17.sp), color = c.fg)
                Text(
                    stringResource(
                        when {
                            state.waitingOnFleet -> R.string.next_step_awaiting
                            state.signedOnToVehicle -> R.string.next_step_blurb
                            else -> R.string.next_step_reconnect
                        },
                    ),
                    style = SType.body,
                    color = c.muted,
                )
            }
        }
    }
}

@Composable
private fun StepTitle(icon: String, well: Color, ink: Color, title: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        IconWell(icon, well = well, ink = ink, size = 32.dp, shape = CircleShape, iconSize = 16.dp, stroke = 2.4f)
        Text(title, style = SType.cardTitle.copy(fontSize = 17.sp), color = Saarthi.colors.fg)
    }
}

/** A light sweeping across a button every few seconds — the design's `.hm-shine`. */
@Composable
private fun Modifier.shine(color: Color): Modifier {
    val sweep by rememberLoop(2_800, Ease.standard, rest = -1f, label = "shine")
    return this
        .clip(RoundedCornerShape(16.dp))
        .drawWithContent {
            drawContent()
            // Across the first 60% of the cycle, then a rest before the next pass.
            val t = (sweep / 0.6f)
            if (sweep < 0f || t > 1f) return@drawWithContent
            val band = size.width * 0.4f
            val x = -band + (size.width * 1.2f + band) * t
            drawRect(Brush.horizontalGradient(listOf(Color.Transparent, color, Color.Transparent), startX = x, endX = x + band))
        }
}
