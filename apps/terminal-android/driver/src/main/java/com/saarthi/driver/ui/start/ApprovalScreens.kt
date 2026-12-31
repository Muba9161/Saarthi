package com.saarthi.driver.ui.start

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.saarthi.design.Aurora
import com.saarthi.design.Brand
import com.saarthi.design.ButtonTone
import com.saarthi.design.Confetti
import com.saarthi.design.Eyebrow
import com.saarthi.design.IconWell
import com.saarthi.design.LineIcon
import com.saarthi.design.LiveDot
import com.saarthi.design.Lucide
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.SaarthiButton
import com.saarthi.design.SaarthiCard
import com.saarthi.design.StatusPill
import com.saarthi.design.StepHeader
import com.saarthi.design.StepScreen
import com.saarthi.design.SuccessDisc
import com.saarthi.design.SystemBars
import com.saarthi.design.brandGradient
import com.saarthi.design.card
import com.saarthi.design.page
import com.saarthi.design.popIn
import com.saarthi.design.rememberLoop
import com.saarthi.design.rise
import com.saarthi.design.stagger
import com.saarthi.driver.R
import com.saarthi.driver.network.DriverApi
import com.saarthi.driver.ui.DriverViewModel

/**
 * Waiting for the fleet.
 *
 * Honest about what scanning did and did not do: it opened a request and
 * authorised nothing, so the vehicle and the word "waiting" lead, and the
 * timeline shows approval as the step still in progress. Cancelling is always
 * offered, because the commonest reason for sitting here is a scan of the
 * wrong truck — and an open request nobody can clear blocks the right one.
 */
@Composable
fun AwaitingApprovalScreen(viewModel: DriverViewModel, assignment: DriverApi.AssignmentDto) {
    val c = Saarthi.colors
    val plate = assignment.registrationNumber
    StepScreen(scroll = true, padding = androidx.compose.foundation.layout.PaddingValues(start = 22.dp, end = 22.dp, top = 16.dp, bottom = 20.dp)) {
        StepHeader(
            eyebrow = stringResource(R.string.awaiting_eyebrow),
            title = stringResource(R.string.awaiting_title),
        )
        CheckingRing(Modifier.align(Alignment.CenterHorizontally).padding(top = 26.dp, bottom = 12.dp).rise(stagger(1)))

        AwaitingVehicleCard(
            plate = plate,
            body = stringResource(R.string.awaiting_body),
            modifier = Modifier.padding(top = 14.dp).rise(stagger(2)),
        )

        AwaitingTimeline(
            done = TimelineEntry(
                plate?.let { stringResource(R.string.awaiting_step_scanned, it) } ?: stringResource(R.string.awaiting_step_sent),
                stringResource(R.string.awaiting_step_scanned_sub),
            ),
            deciding = TimelineEntry(stringResource(R.string.awaiting_step_fleet), stringResource(R.string.awaiting_step_fleet_sub)),
            next = TimelineEntry(stringResource(R.string.awaiting_step_trip), stringResource(R.string.awaiting_step_trip_sub)),
            modifier = Modifier.padding(top = 12.dp).rise(stagger(3)),
        )

        SaarthiButton(
            stringResource(R.string.awaiting_cancel),
            viewModel::cancel,
            Modifier
                .padding(top = 14.dp)
                .rise(stagger(4)),
            tone = ButtonTone.SECONDARY,
            leading = Lucide.ban,
            leadingTint = c.muted,
        )
    }
}

/** The vehicle being waited on, under the amber "Awaiting approval" pill. */
@Composable
private fun AwaitingVehicleCard(plate: String?, body: String, modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    SaarthiCard(modifier, spacing = 8.dp) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Eyebrow(stringResource(R.string.label_vehicle), Modifier.weight(1f))
            StatusPill(
                stringResource(R.string.awaiting_pill),
                background = c.warningBg,
                ink = c.warning,
                live = true,
            )
        }
        plate?.let { Text(it, style = SType.plate(28.sp, tracking = 0.04.em), color = c.fg) }
        Text(body, style = SType.body, color = c.muted)
    }
}

/** One step of a wait: what it says, and the line under it. */
private class TimelineEntry(val title: String, val subtitle: String)

/**
 * A wait in three steps: what was done, who is deciding now, and what comes
 * after — ticked, live and still to come.
 */
@Composable
private fun AwaitingTimeline(
    done: TimelineEntry,
    deciding: TimelineEntry,
    next: TimelineEntry,
    modifier: Modifier = Modifier,
) {
    val c = Saarthi.colors
    SaarthiCard(modifier, spacing = 0.dp) {
        TimelineStep(
            marker = { IconWell(Lucide.check, well = c.action, ink = c.onAction, size = 26.dp, shape = CircleShape, iconSize = 13.dp, stroke = 3f) },
            line = TimelineLine.SOLID,
            title = done.title,
            subtitle = done.subtitle,
        )
        TimelineStep(
            marker = {
                Box(
                    Modifier
                        .size(26.dp)
                        .clip(CircleShape)
                        .border(2.5.dp, c.primary, CircleShape),
                    contentAlignment = Alignment.Center,
                ) { LiveDot(c.primary, size = 8.dp) }
            },
            line = TimelineLine.DASHED,
            title = deciding.title,
            subtitle = deciding.subtitle,
        )
        TimelineStep(
            marker = {
                Box(
                    Modifier
                        .size(26.dp)
                        .clip(CircleShape)
                        .border(2.dp, c.borderStrong, CircleShape),
                )
            },
            line = TimelineLine.NONE,
            title = next.title,
            subtitle = next.subtitle,
            muted = true,
        )
    }
}

private enum class TimelineLine { SOLID, DASHED, NONE }

@Composable
private fun TimelineStep(
    marker: @Composable () -> Unit,
    line: TimelineLine,
    title: String,
    subtitle: String,
    muted: Boolean = false,
) {
    val c = Saarthi.colors
    Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            marker()
            if (line != TimelineLine.NONE) {
                Canvas(
                    Modifier
                        .width(2.dp)
                        .heightIn(min = 20.dp)
                        .height(34.dp),
                ) {
                    drawLine(
                        color = if (line == TimelineLine.SOLID) c.primary else c.borderStrong,
                        start = Offset(size.width / 2f, 0f),
                        end = Offset(size.width / 2f, size.height),
                        strokeWidth = size.width,
                        pathEffect = if (line == TimelineLine.DASHED) {
                            PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 5.dp.toPx()))
                        } else {
                            null
                        },
                    )
                }
            }
        }
        Column(Modifier.padding(bottom = if (line == TimelineLine.NONE) 0.dp else 14.dp)) {
            Text(title, style = SType.bodyStrong, color = if (muted) c.muted else c.fg)
            Text(subtitle, style = SType.small, color = c.subtle)
        }
    }
}

/** The wait itself: an orange arc going round while Vahak keeps asking the fleet. */
@Composable
private fun CheckingRing(modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    val turn by rememberLoop(2_400, label = "checking", rest = 0f)
    Column(
        modifier
            .size(154.dp)
            .drawBehind {
                val width = 14.dp.toPx()
                val inset = Offset(width / 2f, width / 2f)
                val arc = Size(size.width - width, size.height - width)
                drawCircle(
                    Brush.radialGradient(0.55f to c.primary.copy(alpha = 0.22f), 1f to c.primary.copy(alpha = 0f), radius = size.width * 0.72f),
                    radius = size.width * 0.72f,
                )
                drawArc(c.track, 0f, 360f, false, inset, arc, style = Stroke(width))
                drawArc(c.primary, -90f + turn * 360f, 230f, false, inset, arc, style = Stroke(width, cap = StrokeCap.Round))
            }
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterVertically),
    ) {
        LineIcon(Lucide.hourglass, size = 40.dp, color = c.fg, stroke = 1.8f)
        Text(stringResource(R.string.awaiting_checking), style = SType.captionStrong, color = c.fg.copy(alpha = 0.84f), textAlign = TextAlign.Center)
    }
}

/**
 * The fleet said no, with its reason when it gave one.
 *
 * The commonest rejection is the wrong vehicle, which the next scan fixes, so
 * the one action here is "scan a different vehicle" rather than anything that
 * reads like an appeal.
 */
@Composable
fun RejectedScreen(viewModel: DriverViewModel, assignment: DriverApi.AssignmentDto) {
    val c = Saarthi.colors
    val plate = assignment.registrationNumber
    val reason = assignment.rejectionReason?.takeIf { it.isNotBlank() }
    StepScreen(scroll = true) {
        StepHeader(
            eyebrow = stringResource(R.string.rejected_eyebrow),
            title = stringResource(R.string.rejected_title),
        )
        IconWell(
            Lucide.xCircle,
            well = c.dangerSoft,
            ink = c.danger,
            size = 76.dp,
            radius = 26.dp,
            iconSize = 34.dp,
            modifier = Modifier
                .padding(top = 30.dp)
                .popIn(),
        )
        Column(
            Modifier
                .padding(top = 20.dp)
                .rise(stagger(2)),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            StatusPill(stringResource(R.string.rejected_pill), background = c.dangerBg, ink = c.danger)
            if (plate != null) {
                Text(stringResource(R.string.rejected_for), style = SType.lead.copy(fontSize = 16.sp), color = c.muted)
                Text(plate, style = SType.plate(30.sp), color = c.fg)
                Text(stringResource(R.string.rejected_declined), style = SType.lead.copy(fontSize = 16.sp), color = c.muted)
            } else {
                Text(stringResource(R.string.rejected_generic), style = SType.lead.copy(fontSize = 16.sp), color = c.muted)
            }
        }
        SaarthiCard(Modifier.padding(top = 20.dp).rise(stagger(3)), spacing = 8.dp) {
            Eyebrow(stringResource(R.string.rejected_reason))
            Text(
                reason ?: stringResource(R.string.rejected_no_reason),
                style = SType.lead.copy(fontSize = 16.sp),
                color = if (reason != null) c.fg else c.muted,
            )
        }
        Spacer(Modifier.weight(1f).heightIn(min = 24.dp))
        SaarthiButton(stringResource(R.string.rejected_action), viewModel::cancel, Modifier.rise(stagger(4)))
    }
}

/**
 * "You are approved" — shown once, as the fleet's yes arrives.
 *
 * The brand panel, confetti and a written tick; then the one thing to do next,
 * the safety check, before the driver is let through to the dashboard.
 */
@Composable
fun ApprovedScreen(plate: String?, fleetName: String?, onContinue: () -> Unit) {
    val c = Saarthi.colors
    SystemBars(lightContent = true)
    Column(
        Modifier
            .fillMaxSize()
            .page()
            .windowInsetsPadding(WindowInsets.navigationBars),
    ) {
        Box(
            Modifier
                .fillMaxWidth()
                .height(430.dp)
                .brandGradient(RoundedCornerShape(bottomStart = 36.dp, bottomEnd = 36.dp)),
        ) {
            Aurora()
            Confetti(
                colors = listOf(Brand.saffron, Color(0xFF4ADE80), Color.White, Brand.saffronSoft, Color(0xFFF49434), Color(0xFF3DAE79)),
                lefts = listOf(0.05f, 0.13f, 0.21f, 0.30f, 0.38f, 0.46f, 0.54f, 0.62f, 0.70f, 0.78f, 0.86f, 0.94f, 0.17f, 0.66f, 0.42f),
            )
            Column(
                Modifier
                    .align(Alignment.Center)
                    .padding(top = 40.dp, start = 24.dp, end = 24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(18.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Box(
                        Modifier
                            .size(164.dp)
                            .clip(CircleShape)
                            .background(Color.White.copy(alpha = 0.06f)),
                    )
                    SuccessDisc(
                        size = 112.dp,
                        disc = Color.White,
                        tick = Color(0xFF2A845A),
                        halo = Color.White.copy(alpha = 0.14f),
                        haloWidth = 12.dp,
                        tickSize = 56.dp,
                    )
                }
                Column(Modifier.rise(stagger(3)), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(stringResource(R.string.approved_title), style = SType.celebrate, color = Color.White, textAlign = TextAlign.Center)
                    Text(
                        fleetName?.let { stringResource(R.string.approved_by, it) } ?: stringResource(R.string.approved_by_generic),
                        style = SType.lead,
                        color = Color.White.copy(alpha = 0.8f),
                        textAlign = TextAlign.Center,
                        modifier = Modifier.padding(top = 6.dp),
                    )
                }
                plate?.let {
                    Text(
                        it,
                        style = SType.plate(22.sp),
                        color = Color(0xFF18181B),
                        modifier = Modifier
                            .rise(stagger(4))
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color.White)
                            .padding(horizontal = 16.dp, vertical = 10.dp),
                    )
                }
            }
        }
        Column(
            Modifier
                .weight(1f)
                .padding(start = 22.dp, end = 22.dp, top = 22.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                Modifier
                    .rise(stagger(5))
                    .fillMaxWidth()
                    .card()
                    .padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                IconWell(Lucide.shieldCheck, well = c.successSoft, ink = c.success, iconSize = 22.dp)
                Column {
                    Text(stringResource(R.string.before_drive_title), style = SType.cardTitle, color = c.fg)
                    Text(stringResource(R.string.before_drive_body), style = SType.small, color = c.muted)
                }
            }
            Spacer(Modifier.weight(1f))
            SaarthiButton(
                stringResource(R.string.approved_action),
                onContinue,
                Modifier.rise(stagger(6)),
                trailing = Lucide.arrowRight,
            )
        }
    }
}
