package com.saarthi.core.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Build
import androidx.compose.material.icons.rounded.CloseFullscreen
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.LocalGasStation
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Logout
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material.icons.rounded.OpenInFull
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Sensors
import androidx.compose.material.icons.rounded.Sos
import androidx.compose.material.icons.rounded.Storefront
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.saarthi.core.domain.AssistantState
import com.saarthi.core.domain.NavigationAnnouncer
import com.saarthi.core.domain.TerminalState
import com.saarthi.core.network.RouteDto
import com.saarthi.core.telemetry.Metric
import com.saarthi.core.CoreConfig
import com.saarthi.core.telemetry.TelemetrySnapshot
import com.saarthi.core.ui.AiBlob
import com.saarthi.core.ui.ConnectionBanner
import com.saarthi.core.ui.ControlDrawer
import com.saarthi.core.ui.ControlHandle
import com.saarthi.core.ui.DrawerAction
import com.saarthi.core.ui.GlassBackdrop
import com.saarthi.core.ui.GlassCard
import com.saarthi.core.ui.Gauge
import com.saarthi.core.ui.GaugeBand
import com.saarthi.core.ui.GaugeSizes
import com.saarthi.core.ui.Gutter
import com.saarthi.core.ui.LivePulse
import com.saarthi.core.ui.SolidCard
import com.saarthi.core.ui.LocalDarkCockpit
import com.saarthi.core.ui.LocalReducedMotion
import com.saarthi.core.ui.Radius
import com.saarthi.core.ui.Readout
import com.saarthi.core.ui.SaarthiDanger
import com.saarthi.core.ui.SaarthiSuccess
import com.saarthi.core.ui.SaarthiWarning
import com.saarthi.core.ui.SimulatedTag
import com.saarthi.core.ui.StatusTone
import com.saarthi.core.ui.TerminalMap
import com.saarthi.core.ui.TerminalViewModel
import com.saarthi.core.update.UpdateInstaller
import com.saarthi.core.update.UpdateManager
import com.saarthi.core.ui.TouchTarget
import com.saarthi.core.ui.SpeakDriverWarnings
import com.saarthi.core.util.DebugLog
import com.saarthi.core.voice.VoiceAssistant
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * The cockpit (specification sections 22, 23 and 56).
 *
 * **The map is the screen.** It runs edge to edge behind everything, and the
 * instruments, the driver and the controls float on it as frosted panels. The
 * previous version boxed the map into a card at the top of a column and stacked
 * the rest underneath, which is a settings screen with a map in it — the driver
 * got a postcard of the road while three quarters of the display showed grey
 * panels they were not looking at.
 *
 * Three rules follow, and all three come from where this screen lives:
 *
 * **Everything can be cleared away except speed, the route and SOS.** The expand
 * control empties the screen down to the map; those three stay, because a driver
 * who asked for a clearer map has not stopped needing them.
 *
 * **The layout changes when the vehicle moves.** Stationary, the driver gets
 * everything. Moving, most of it goes — section 23's rule that the interface
 * must not encourage complex interaction while driving, honoured by removing the
 * interactions rather than hoping nobody uses them.
 *
 * **The layout changes with the screen.** A dash display puts the controls in
 * one row; a phone stacks them, and the map is full-bleed on both.
 */
@Composable
fun CockpitScreen(
    viewModel: TerminalViewModel,
    expanded: Boolean,
    onOpenAdmin: () -> Unit,
    /**
     * Where the host app keeps its account settings, if it has any.
     *
     * Null on the fitted tablet, which has no personal account to protect — it
     * holds a device credential and is shared between drivers. The driver app
     * passes a route to Saarthi Quick Login, and it has to be reachable from
     * here: a driver already signed on to a vehicle never returns to the screen
     * where they chose their truck, so without this the PIN and fingerprint
     * settings would be unreachable for exactly the drivers who use the app most.
     */
    onOpenSecurity: (() -> Unit)? = null,
    /**
     * A sheet to open with, when the host app is arriving from somewhere
     * specific.
     *
     * The driver app's dashboard has a Nearby tile, and a tile that drops
     * somebody on a map and leaves them to find the control themselves is a tile
     * that lied about what it does. Defaulted to null so the fitted terminal —
     * which is only ever entered from itself — is unaffected.
     */
    initialSheet: CockpitSheet? = null,
) {
    val state by viewModel.uiState.collectAsState()
    val assistant by viewModel.assistant.collectAsState()
    val sosArmed by viewModel.sosArmed.collectAsState()
    val sosReference by viewModel.sosReference.collectAsState()
    val updateState by viewModel.updateState.collectAsState()

    val selfie by viewModel.selfie.collectAsState()

    var sheet by remember(initialSheet) { mutableStateOf(initialSheet) }

    /*
     * How big the dials are, decided once, from the screen.
     *
     * `expanded` asks only how *wide* the screen is, so a phone on its side and
     * a dash display both take the two-column layout — which is right, they
     * both have room for a map beside a rail. But the rail is about 280dp tall
     * on the phone against more than twice that on the display, and the same
     * dials in both left fuel and coolant below the fold on the phone.
     *
     * So width picks the layout and height picks the dial. Both readings come
     * from here, and every other part of the screen that has to agree with them
     * derives from `dialSize` rather than asking the configuration again.
     */
    val shortScreen = LocalConfiguration.current.screenHeightDp < 500
    val dialSize = when {
        !expanded -> GaugeSizes.Compact
        shortScreen -> GaugeSizes.Dense
        else -> GaugeSizes.Regular
    }

    /**
     * Odometer and mileage live in the drawer whenever the cluster is too small
     * to carry them — the exact complement of the cluster's own condition, so
     * they are never in both places and, more importantly, never in neither.
     */
    val readoutsInDrawer = dialSize < GaugeSizes.Regular

    /*
     * Whether the camera is still tracking the vehicle.
     *
     * A driver looking ahead down the route drags the map; the next GPS fix used
     * to yank it straight back, which made looking ahead impossible. Panning
     * stops the tracking and raises the recentre control.
     *
     * And then it comes back on its own. That second half was missing, and its
     * absence was most of what "the map does not move with the marker" described:
     * a tablet bracketed beside a gear lever collects accidental touches all day,
     * every one of them ended tracking permanently, and the driver was left
     * dragging the map back by hand for the rest of the shift. Every navigator
     * resumes after a quiet interval, and so does this — while leaving the
     * recentre control for a driver who wants it back immediately.
     */
    var followVehicle by remember { mutableStateOf(true) }

    /** Bumped on every pan, so the resume timer restarts rather than stacking. */
    var panEpoch by remember { mutableStateOf(0) }

    LaunchedEffect(followVehicle, panEpoch) {
        if (followVehicle) return@LaunchedEffect
        delay(RESUME_FOLLOW_MS)
        followVehicle = true
    }

    /** Panels cleared away, map to the edges. See the note on this screen. */
    var expandMap by remember { mutableStateOf(false) }

    /** Whether the controls are showing. Closed by default — see [ControlDrawer]. */
    var drawerOpen by remember { mutableStateOf(false) }

    val moving = state.moving
    val telemetry = state.telemetry
    val context = LocalContext.current

    /*
     * Listen for what the package installer decides.
     *
     * The result arrives long after the app handed the file over — Android was
     * showing its own dialog in between — and it arrives as a broadcast, so
     * there is nothing to await. Registered for as long as this screen exists
     * and torn down with it; a manifest receiver would wake the app for a
     * session nobody is watching.
     */
    DisposableEffect(context) {
        val receiver = UpdateInstaller.observe(context) { reason ->
            viewModel.updateInstallFailed(reason)
        }
        onDispose { runCatching { context.unregisterReceiver(receiver) } }
    }

    val route by viewModel.route.collectAsState()

    /*
     * The journey, as the view model is following it.
     *
     * The next turn, what is left, whether the driver has come off the route and
     * whether they have arrived — all computed against the polyline on every
     * fix, in one object. It used to be recomputed here, inside the composition,
     * from whichever manoeuvre point happened to be nearest in a straight line:
     * so the banner pointed at junctions already behind the cab, and it
     * refreshed when the clock ticked rather than when the vehicle moved.
     */
    val navigation by viewModel.navigation.collectAsState()

    /*
     * Show the driver where they are going, once.
     *
     * Incremented when the destination changes, which is the map's cue to frame
     * the whole route before handing the camera back to the vehicle. Choosing a
     * petrol pump and being shown no more of the map than you could already see
     * is the other half of what was reported.
     */
    var frameRouteRequest by remember { mutableStateOf(0) }
    LaunchedEffect(route?.destination?.latitude, route?.destination?.longitude) {
        if (route != null) {
            followVehicle = true
            frameRouteRequest += 1
        }
    }

    /*
     * Voice.
     *
     * Created here rather than in the application object because it holds a
     * microphone: it exists for exactly as long as the cockpit is on screen, and
     * a driver who signs off gets the recogniser released with the screen rather
     * than left running for the rest of the shift.
     */
    val voice = remember {
        VoiceAssistant(
            context = context,
            // The engine reports the transition itself through `onStateChange`,
            // including the case where waking fails to open the microphone. This
            // is only the hook for anything else that should happen on a wake.
            onWake = {},
            onUtterance = { heard -> viewModel.ask(heard, spoken = true) },
            /*
             * The engine drives the state, rather than each caller setting it on
             * the way in and nobody clearing it on the way out.
             *
             * That was the old arrangement, and it meant the assistant showed as
             * listening from the first wake word until a driver happened to
             * dismiss a card — so the one indicator that says whether the cab
             * microphone is live was permanently stuck on. Transitions now come
             * from the class that actually knows.
             */
            onStateChange = { next -> viewModel.setAssistantState(next) },
        )
    }
    val voiceAmplitude by voice.amplitude.collectAsState()
    val assistantBusy by voice.assistantBusy.collectAsState()

    /*
     * The speaker and the microphone have different lifetimes.
     *
     * Text-to-speech comes up with the cockpit and stays: spoken turn
     * instructions are the whole reason navigation is usable at speed, and they
     * must not depend on a wake word that is off by default. Listening is the
     * one that waits to be asked for — a microphone in a cab where people have
     * private conversations, and a real cost in battery.
     *
     * They used to be started together, which is why a terminal with the default
     * settings could navigate a driver across a state in complete silence.
     */
    DisposableEffect(Unit) {
        voice.prepareSpeech()
        onDispose { voice.releaseSpeech() }
    }

    DisposableEffect(viewModel.settings.wakeWordEnabled) {
        if (viewModel.settings.wakeWordEnabled) voice.startListening()
        onDispose { voice.stopListening() }
    }

    /*
     * Turn instructions, spoken.
     *
     * The banner tells a driver where to turn on a screen they must not be
     * looking at, which makes it half a feature. This is the other half.
     *
     * All the judgement — which cue, which band, how often, in what words — is
     * in [NavigationAnnouncer], which is pure and tested. What lives here is
     * only the two things that need the running app: whether the driver has
     * asked for silence, and whether Saarthi is already using the speaker.
     */
    val guidanceOn by viewModel.voiceGuidance.collectAsState()
    val guidanceMuted = !guidanceOn
    val announcer = remember { NavigationAnnouncer() }

    LaunchedEffect(navigation, telemetry.at, guidanceMuted, assistantBusy) {
        if (guidanceMuted || !voice.canSpeak) return@LaunchedEffect

        /*
         * Never talk over the driver, or over Saarthi answering them.
         *
         * Gated on the *audio channel* rather than on `assistant.state`, which
         * describes the card on screen and stays in SPEAKING until somebody
         * dismisses it — waiting on that would silence navigation for the rest
         * of the shift after a single question. THINKING is included because it
         * is the gap between the driver asking and the answer arriving, and
         * filling it with a turn instruction reads as the terminal ignoring them.
         *
         * The whole evaluation is skipped rather than the sentence discarded, so
         * the announcer's state does not advance — on the next fix the vehicle
         * is closer and the cue that gets spoken is the one that is true *then*,
         * rather than a stale instruction queued behind a conversation.
         */
        if (assistantBusy || assistant.state == AssistantState.THINKING) return@LaunchedEffect

        // A previewed route is a drawing, not a journey. Passing a null key
        // resets the announcer, so pressing Start opens with "Heading to …"
        // rather than resuming mid-sentence from a route the driver was only
        // looking at.
        val route = navigation.route?.takeIf { navigation.guiding }
        val cue = announcer.next(
            NavigationAnnouncer.Input(
                journeyKey = route?.let {
                    "${it.destination.name}|${it.destination.latitude}|${it.destination.longitude}"
                },
                // The polyline's own identity, so a re-route to the same place
                // resets the manoeuvres without repeating the opening line.
                routeKey = route?.let { "${it.geometry.size}|${it.distanceKm}|${it.summary}" },
                destinationName = route?.destination?.name.orEmpty(),
                routeDistanceKm = route?.distanceKm ?: 0.0,
                routeDurationMinutes = route?.durationMinutes ?: 0,
                instruction = navigation.step?.instruction,
                maneuver = navigation.step?.maneuver,
                modifier = navigation.step?.modifier,
                roadName = navigation.step?.name,
                stepMetres = navigation.stepMetres,
                speedKph = telemetry.value(Metric.SPEED) ?: 0.0,
                rerouting = navigation.rerouting,
                rerouteFailed = navigation.rerouteFailed,
                arrived = navigation.arrived,
                nowMs = System.currentTimeMillis(),
            ),
        )

        if (cue != null) voice.speakGuidance(cue)
    }

    SpeakDriverWarnings(viewModel, voice)

    /*
     * The assistant always goes away.
     *
     * Every path out of a non-idle state used to depend on something else
     * finishing: speech ending, an answer arriving, a driver tapping a card. Any
     * one of those failing — no speech engine, a request that never returns, a
     * recogniser that dies mid-phrase — left the blob on screen for the rest of
     * the session with nothing on the cockpit able to clear it.
     *
     * Those individual paths are fixed, but a visible indicator that *can* get
     * stuck is a class of bug worth closing rather than a list of cases worth
     * chasing. This is the backstop: whatever the assistant is doing, if it is
     * still doing it well past the point of plausibility, it stops.
     *
     * The budgets differ because the states do — listening is bounded by the
     * recogniser's own timeout, thinking by a network round trip, speaking by
     * the length of an answer. `setAssistantState` rather than `dismiss`, so a
     * spoken answer stays on screen to be read after the blob has gone.
     */
    LaunchedEffect(assistant.state) {
        val budget = when (assistant.state) {
            AssistantState.IDLE -> return@LaunchedEffect
            AssistantState.LISTENING -> 15_000L
            AssistantState.THINKING -> 25_000L
            AssistantState.SPEAKING -> 45_000L
            AssistantState.ERROR -> 8_000L
        }
        delay(budget)
        DebugLog.warn("voice", "Assistant stuck in ${assistant.state}; clearing")
        viewModel.setAssistantState(AssistantState.IDLE)
    }

    // Read the answer aloud when the question was asked aloud. A driver who
    // spoke to the terminal is a driver who cannot look at it.
    LaunchedEffect(assistant.answer) {
        val answer = assistant.answer
        if (answer != null && assistant.state == AssistantState.SPEAKING) {
            voice.speak(answer)
        }
    }

    /*
     * The screen's own ground.
     *
     * The map used to run edge to edge behind everything, which left the cards
     * apparently floating on a road. Android Auto gives the map a bounded panel
     * and stands the cards on the system's background beside it — two areas, not
     * one busy one — so the background is drawn first and the map is placed into
     * its share of it.
     */
    Box(
        Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
    ) {

        // Shared by both layouts, so they cannot drift apart.
        /*
         * Asking the assistant.
         *
         * Voice where the microphone is available, and the text sheet where it
         * is not — a terminal whose microphone permission was refused must still
         * be able to ask a question. The wake phrase reaches the same place
         * without the drawer being opened at all, which is the path a driver
         * mid-corner should be taking.
         */
        val openAssistant: () -> Unit = {
            if (voice.available) {
                voice.listenNow()
                viewModel.setAssistantState(AssistantState.LISTENING)
            } else {
                sheet = CockpitSheet.ASSISTANT
            }
        }

        val signOff: () -> Unit = {
            if (state.state == TerminalState.TRIP_ACTIVE) {
                viewModel.completeTrip()
            } else {
                viewModel.endSession()
            }
            Unit
        }

        /*
         * The instrument cluster.
         *
         * Four dials, because that is what a driver has spent their life reading
         * and a screen has no reason to be different. Speed and engine speed
         * change continuously and are caught by needle position long before the
         * digits are parsed; fuel and coolant move slowly and are read the same
         * way a dashboard's are — by where they sit, not by what they say.
         *
         * A dial with nothing to show stays empty rather than resting at zero.
         * On a fuel gauge those look identical and mean opposite things.
         */
        val gauges: @Composable ColumnScope.() -> Unit = {
            AnimatedVisibility(visible = sosArmed, enter = panelEnter(), exit = panelExit()) {
                SosConfirmation(
                    onConfirm = { viewModel.triggerSos() },
                    onCancel = { viewModel.cancelSos() },
                )
            }

            sosReference?.let { reference -> EmergencyRaisedCard(reference) }

            /*
             * A newer build of this app.
             *
             * Never while the vehicle is moving. An update is a five-minute
             * interruption that ends with the app restarting, and section 23 is
             * explicit that the interface must not invite that at speed — so the
             * card simply is not there until the truck stops. The build does not
             * go anywhere; it is offered again at the next standstill.
             */
            AnimatedVisibility(
                visible = updateState !is UpdateManager.State.Idle && !moving,
                enter = panelEnter(),
                exit = panelExit(),
            ) {
                UpdateCard(
                    state = updateState,
                    onDownload = { viewModel.downloadUpdate() },
                    onInstall = { viewModel.installUpdate() },
                    onDismiss = { viewModel.dismissUpdate() },
                )
            }

            AnimatedVisibility(
                visible = state.state == TerminalState.READY && !moving,
                enter = panelEnter(),
                exit = panelExit(),
            ) {
                StartTripCard(compact = expanded, onStart = { viewModel.startTrip() })
            }

            assistant.answer?.let { answer ->
                AssistantCard(
                    answer = answer,
                    transcript = assistant.transcript,
                    caveats = assistant.caveats,
                    onDismiss = { viewModel.dismissAssistant() },
                )
            }

            GaugeCluster(
                telemetry = telemetry,
                dialSize = dialSize,
                modifier = Modifier.fillMaxWidth(),
            )
        }

        /*
         * The layout, and it is the one every in-car system uses: **a map, a
         * column of cards beside or below it, and one bar along the bottom that
         * never moves.**
         *
         *  * **Wide** (tablet, phone in landscape): map left, cards in a rail
         *    down the right at a fixed 360dp. Fixed rather than a fraction,
         *    because 42% of a landscape phone is 336dp and the same fraction of
         *    a tablet is 500 — one was too narrow to read and the other wasted
         *    half the map.
         *  * **Tall and narrow** (phone upright): map on top, cards under it,
         *    full width — where a card has the room to be read at a glance
         *    rather than squeezed into a quadrant.
         */
        Column(
            Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 10.dp, vertical = 8.dp),
        ) {
            Row(
                Modifier.fillMaxWidth().weight(1f),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                /*
                 * The map occupies its own panel, not the whole screen.
                 *
                 * Full-bleed, it ran on underneath the cards — which is why the
                 * right-hand column looked like it was floating on nothing in
                 * particular. Android Auto gives the map a bounded region and
                 * puts the cards beside it, and the boundary is most of what
                 * makes the arrangement read as two areas rather than one busy
                 * one.
                 *
                 * The exception is [expandMap]: asking for a bigger map should
                 * give the whole screen, so the panel drops its inset and its
                 * corners and runs to the edges.
                 */
                MapPanel(
                    state = state,
                    route = route,
                    navigation = navigation,
                    moving = moving,
                    followVehicle = followVehicle,
                    frameRouteRequest = frameRouteRequest,
                    guidanceMuted = guidanceMuted,
                    onStartNavigation = { viewModel.startNavigation() },
                    onToggleGuidance = {
                        viewModel.setVoiceGuidance(guidanceMuted)
                        // Stop mid-sentence. A driver reaching for the mute
                        // button wants the talking to stop now, not at the end
                        // of the road name.
                        if (!guidanceMuted) voice.stopSpeaking()
                    },
                    showStatus = !expanded,
                    fullBleed = expandMap,
                    onToggleExpand = { expandMap = !expandMap },
                    onRecentre = { followVehicle = true },
                    onPanned = {
                        followVehicle = false
                        panEpoch += 1
                    },
                    onCancelRoute = { viewModel.clearRoute() },
                    onOpenAdmin = onOpenAdmin,
                    modifier = Modifier.weight(1f).fillMaxHeight(),
                )

                if (expanded) {
                    AnimatedVisibility(
                        visible = !expandMap,
                        enter = panelEnter(),
                        exit = panelExit(),
                    ) {
                        Column(
                            /*
                             * A fixed column, so the map keeps the majority.
                             *
                             * 330dp is what two readable dials side by side
                             * need and no more. Fixed rather than a fraction
                             * because a fraction gives a landscape phone too
                             * little and a tablet far too much — held at this
                             * width the map takes about sixty per cent of a
                             * phone and three quarters of a dash display, which
                             * is the right way round.
                             */
                            Modifier
                                .width(330.dp)
                                .fillMaxHeight()
                                .verticalScroll(rememberScrollState()),
                            // Tighter than the portrait stack. A landscape phone
                            // has roughly 320dp of rail, and at 10dp the driver
                            // card was left half under the bar.
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                            content = gauges,
                        )
                    }
                }
            }

            if (!expanded) {
                AnimatedVisibility(visible = !expandMap, enter = panelEnter(), exit = panelExit()) {
                    Column(
                        Modifier.fillMaxWidth().padding(top = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        content = gauges,
                    )
                }
            }

            Spacer(Modifier.height(8.dp))

            /*
             * The foot of the screen: one line, two things.
             *
             * The handle takes the width it needs to be grabbed and SOS sits at
             * the end of the same row. Giving the emergency control a row of its
             * own would have cost sixty points of map for a button that is
             * sixty-four points wide — and pushed the handle further from the
             * thumb that reaches for it.
             */
            Row(
                Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                GlassCard(Modifier.weight(1f), contentPadding = 0.dp) {
                    ControlHandle(
                        onOpen = { drawerOpen = true },
                        label = "Show services, vehicle and sign-off",
                    )
                }
                SosButton(
                    armed = sosArmed,
                    onClick = { if (sosArmed) viewModel.triggerSos() else viewModel.armSos() },
                )
            }
        }

        /*
         * The controls, on request.
         *
         * Everything that used to sit permanently along the foot — services, the
         * vehicle's own screens, sign-off, the assistant, diagnostics — lives
         * here now. It is a row of things to hit by accident on a moving
         * dashboard, and section 23 asks the interface not to invite that.
         *
         * The assistant comes in here too. It is a deliberate act, not a reflex:
         * a driver who needs it mid-corner says the wake phrase rather than
         * finding a button.
         */
        ControlDrawer(
            visible = drawerOpen,
            onDismiss = { drawerOpen = false },
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(horizontal = 10.dp, vertical = 8.dp),
        ) {
            /*
             * The figures the cluster gave up.
             *
             * Odometer and mileage are read at a standstill, not glanced at
             * mid-corner, so they belong behind a deliberate gesture rather than
             * competing with the map. The condition is the exact complement of
             * the cluster's, deliberately: wherever the dials are compact the
             * cluster drops these two, and the drawer picks them up. They are
             * never in both places, and — the part that matters — never in
             * neither, which is what a phone on its side would have got if this
             * had kept asking about width alone.
             */
            if (readoutsInDrawer) {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Readout(
                        label = "Odometer",
                        value = telemetry.value(Metric.ODOMETER)
                            ?.let { "%,d".format(it.toLong()) },
                        unit = "km",
                        simulated = telemetry.isSimulated(Metric.ODOMETER),
                        modifier = Modifier.weight(1f),
                    )
                    Readout(
                        label = "Mileage",
                        value = run {
                            val rate = telemetry.value(Metric.FUEL_RATE)
                            val speed = telemetry.value(Metric.SPEED)
                            if (rate != null && rate > 0.1 && speed != null && speed > 5.0) {
                                "%.1f".format(speed / rate)
                            } else {
                                null
                            }
                        },
                        unit = "km/L",
                        simulated = telemetry.isSimulated(Metric.FUEL_RATE),
                        modifier = Modifier.weight(1f),
                    )
                }
                Spacer(Modifier.height(10.dp))
            }

            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (moving) {
                    // Moving: one destination, and it is fuel. A driver at speed
                    // asking for anything else should be asking out loud.
                    DrawerAction(
                        Icons.Rounded.LocalGasStation,
                        "Fuel nearby",
                        Modifier.weight(1f),
                    ) {
                        drawerOpen = false
                        viewModel.findServices("FUEL")
                        sheet = CockpitSheet.SERVICES
                    }
                } else {
                    DrawerAction(Icons.Rounded.Storefront, "Services", Modifier.weight(1f)) {
                        drawerOpen = false
                        sheet = CockpitSheet.SERVICES
                    }
                    DrawerAction(Icons.Rounded.DirectionsCar, "Vehicle", Modifier.weight(1f)) {
                        drawerOpen = false
                        sheet = CockpitSheet.VEHICLE
                    }
                }
            }

            Spacer(Modifier.height(8.dp))

            Row(
                Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                DrawerAction(Icons.Rounded.AutoAwesome, "Ask Saarthi", Modifier.weight(1f)) {
                    drawerOpen = false
                    openAssistant()
                }
                if (!moving) {
                    DrawerAction(
                        Icons.Rounded.Logout,
                        if (state.state == TerminalState.TRIP_ACTIVE) "End trip" else "Sign off",
                        Modifier.weight(1f),
                    ) {
                        drawerOpen = false
                        signOff()
                    }
                }
            }

            if (!moving) {
                Spacer(Modifier.height(8.dp))
                /*
                 * The last row differs by product, and only here.
                 *
                 * A fitted tablet needs diagnostics: an engineer may have to
                 * reach a unit nobody can physically get to. A driver's own
                 * phone has no such need — its owner can reinstall the app —
                 * and what they do need is a way to pair the OBD adapter they
                 * were handed with the vehicle keys.
                 */
                if (CoreConfig.host == CoreConfig.Host.DRIVER) {
                    onOpenSecurity?.let { openSecurity ->
                        DrawerAction(
                            Icons.Rounded.Lock,
                            "Sign-in and security",
                            Modifier.fillMaxWidth(),
                        ) {
                            drawerOpen = false
                            openSecurity()
                        }
                        Spacer(Modifier.height(8.dp))
                    }

                    DrawerAction(
                        Icons.Rounded.Sensors,
                        if (telemetry.isReadingFromObd) "Adapter connected" else "Connect adapter",
                        Modifier.fillMaxWidth(),
                        // Connected is a one-way door. The adapter is the only
                        // source of real engine data, and a driver who could
                        // switch it off mid-shift would leave the fleet with a
                        // journey that silently stopped reporting anything the
                        // GPS cannot see.
                        enabled = !telemetry.isReadingFromObd,
                    ) {
                        drawerOpen = false
                        sheet = CockpitSheet.ADAPTER
                    }
                } else {
                    DrawerAction(
                        Icons.Rounded.Build,
                        "Terminal diagnostics",
                        Modifier.fillMaxWidth(),
                    ) {
                        drawerOpen = false
                        onOpenAdmin()
                    }
                }
            }
        }

        /*
         * Saarthi, when Saarthi is actually doing something.
         *
         * Hidden at idle and floated over the map the moment the wake phrase
         * lands — which is what "pops up when I say Hey Saarthi" means, and also
         * what makes the shape informative: a blob on screen now means the
         * microphone is live or an answer is coming, rather than meaning nothing
         * at all because it is always there.
         *
         * Over the map rather than in the bar, because at that moment it is the
         * only thing the driver is interacting with, and 88dp of it is readable
         * in peripheral vision where 52dp in a row of six was not.
         */
        AnimatedVisibility(
            visible = assistant.state != AssistantState.IDLE,
            enter = fadeIn(tween(160)) + scaleIn(initialScale = 0.8f, animationSpec = tween(200)),
            exit = fadeOut(tween(140)) + scaleOut(targetScale = 0.8f, animationSpec = tween(160)),
            modifier = Modifier.align(Alignment.Center),
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                AiBlob(
                    state = assistant.state,
                    size = 108.dp,
                    amplitude = voiceAmplitude,
                    // Tapping the blob puts it away. A driver who set it off by
                    // accident — and the wake phrase does fire on road noise —
                    // needs one obvious way to stop it that is not a menu.
                    onClick = { viewModel.dismissAssistant() },
                )
                assistant.transcript?.takeIf { it.isNotBlank() }?.let { heard ->
                    Spacer(Modifier.height(12.dp))
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.92f),
                        // Same trap as the navigation banner: an alpha'd
                        // copy of `surface` matches no role, so the
                        // transcript would render black on dark glass.
                        contentColor = MaterialTheme.colorScheme.onSurface,
                        shadowElevation = 6.dp,
                    ) {
                        Text(
                            "“$heard”",
                            Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                            style = MaterialTheme.typography.bodyLarge,
                            maxLines = 2,
                        )
                    }
                }
            }
        }

        // --- Sheets -----------------------------------------------------------
        when (sheet) {
            CockpitSheet.SERVICES -> ServicesSheet(viewModel, expanded) { sheet = null }
            CockpitSheet.VEHICLE -> VehicleSheet(viewModel) { sheet = null }
            CockpitSheet.ASSISTANT -> AssistantSheet(viewModel) { sheet = null }
            CockpitSheet.ADAPTER -> AdapterSheet(viewModel) { sheet = null }
            null -> Unit
        }
    }
}

enum class CockpitSheet { SERVICES, VEHICLE, ASSISTANT, ADAPTER }

/**
 * How long the map stays where the driver put it before tracking resumes.
 *
 * Long enough to read the road ahead or check a junction; short enough that an
 * accidental knock does not leave the vehicle sliding off the screen for the
 * rest of the shift. Twelve seconds is roughly what in-car systems settle on,
 * and it is the number that matters most to the complaint this fixes: without
 * it, every stray touch was permanent.
 */
private const val RESUME_FOLLOW_MS = 12_000L

// ---------------------------------------------------------------------------
// Speed
// ---------------------------------------------------------------------------

/**
 * The instrument cluster.
 *
 * Four dials in the order a dashboard puts them: the two that change constantly
 * on the left, the two that change slowly on the right. On a wide screen they
 * run across in one row; on a phone they pair off two by two, which keeps each
 * dial large enough to read at a glance rather than shrinking four of them into
 * a strip.
 *
 * Ranges are fixed rather than adaptive. A gauge that rescales itself is a gauge
 * whose needle position means something different from one minute to the next,
 * and the whole value of a dial is that the same angle always means the same
 * thing. 140 km/h and 5,000 rpm cover any road vehicle Saarthi runs on; a value
 * past either pins the needle instead of redrawing the dial.
 */
@Composable
private fun GaugeCluster(
    telemetry: TelemetrySnapshot,
    /** How large the dials are drawn — chosen from the screen by the caller. */
    dialSize: Dp,
    modifier: Modifier = Modifier,
) {
    val speed = telemetry.value(Metric.SPEED)
    val rpm = telemetry.value(Metric.RPM)
    val fuel = telemetry.value(Metric.FUEL_LEVEL)
    val coolant = telemetry.value(Metric.COOLANT_TEMPERATURE)

    val speedGauge: @Composable (Modifier) -> Unit = { m ->
        Gauge(
            label = "Speed",
            value = speed,
            max = 140.0,
            unit = "km/h",
            // Above ninety is where a loaded truck stops being comfortable, and
            // where most Indian state limits sit for goods vehicles.
            bands = listOf(GaugeBand(90f / 140f, 1f, SaarthiWarning)),
            tone = if ((speed ?: 0.0) >= 90) SaarthiWarning else null,
            simulated = telemetry.isSimulated(Metric.SPEED),
            dialSize = dialSize,
            modifier = m,
        )
    }
    val rpmGauge: @Composable (Modifier) -> Unit = { m ->
        Gauge(
            label = "Engine",
            value = rpm,
            max = 5_000.0,
            unit = "rpm",
            // The redline, printed on the dial the way it is on a real one.
            bands = listOf(GaugeBand(3_500f / 5_000f, 1f, SaarthiDanger)),
            tone = if ((rpm ?: 0.0) >= 3_500) SaarthiDanger else null,
            simulated = telemetry.isSimulated(Metric.RPM),
            dialSize = dialSize,
            modifier = m,
        )
    }
    val fuelGauge: @Composable (Modifier) -> Unit = { m ->
        Gauge(
            label = "Fuel",
            value = fuel,
            max = 100.0,
            unit = "%",
            // The reserve, at the bottom of the dial where a driver looks for it.
            bands = listOf(GaugeBand(0f, 0.15f, SaarthiWarning)),
            tone = when {
                fuel == null -> null
                fuel <= 8 -> SaarthiDanger
                fuel <= 20 -> SaarthiWarning
                else -> SaarthiSuccess
            },
            simulated = telemetry.isSimulated(Metric.FUEL_LEVEL),
            dialSize = dialSize,
            modifier = m,
        )
    }
    val coolantGauge: @Composable (Modifier) -> Unit = { m ->
        Gauge(
            label = "Coolant",
            value = coolant,
            max = 130.0,
            unit = "°C",
            // Past 100 is hot, past 108 is a stop-the-vehicle problem.
            bands = listOf(GaugeBand(100f / 130f, 1f, SaarthiDanger)),
            tone = when {
                coolant == null -> null
                coolant >= 108 -> SaarthiDanger
                coolant >= 100 -> SaarthiWarning
                else -> null
            },
            simulated = telemetry.isSimulated(Metric.COOLANT_TEMPERATURE),
            dialSize = dialSize,
            modifier = m,
        )
    }

    GlassCard(modifier, contentPadding = 10.dp) {
        /*
         * Two by two, in every orientation.
         *
         * The dials sit in the side column, and that column is narrow whichever
         * way the screen is turned — a phone upright gives it the full width and
         * a phone sideways gives it a fixed 330dp. Four across either of those
         * is roughly ninety points per dial, at which point the needle is a
         * smudge and the figure inside it does not fit. Two by two keeps each
         * one large enough to read at the glance a dial exists for.
         */
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            speedGauge(Modifier.weight(1f))
            rpmGauge(Modifier.weight(1f))
        }
        Spacer(Modifier.height(10.dp))
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            fuelGauge(Modifier.weight(1f))
            coolantGauge(Modifier.weight(1f))
        }

        /*
         * The figures a dial cannot carry.
         *
         * Odometer and mileage are read deliberately rather than glanced at, and
         * neither has a meaningful "position on a range" — an odometer's scale
         * would be the life of the vehicle. So they stay as numbers, under the
         * dials, where they do not compete with them.
         */
        val odometer = telemetry.value(Metric.ODOMETER)?.let { "%,d".format(it.toLong()) }
        val fuelRate = telemetry.value(Metric.FUEL_RATE)
        val mileage = if (
            fuelRate != null && fuelRate > 0.1 && speed != null && speed > 5.0
        ) {
            "%.1f".format(speed / fuelRate)
        } else {
            null
        }

        /*
         * Odometer and mileage, only where there is room.
         *
         * Neither is glanced at — they are read deliberately, at a standstill —
         * and on a phone they were the rows that pushed the cluster past the
         * map. Nothing is lost: the drawer carries them, one tap away.
         */
        if (dialSize >= GaugeSizes.Regular && (odometer != null || mileage != null)) {
            Spacer(Modifier.height(12.dp))
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Readout(
                    label = "Odometer",
                    value = odometer,
                    unit = "km",
                    simulated = telemetry.isSimulated(Metric.ODOMETER),
                    modifier = Modifier.weight(1f),
                )
                Readout(
                    label = "Mileage",
                    value = mileage,
                    unit = "km/L",
                    simulated = telemetry.isSimulated(Metric.FUEL_RATE),
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

/**
 * The driver, and the face that was photographed to authorise them.
 *
 * Somebody putting their head into the cab is asking a single question — "is the
 * person driving this truck the person Saarthi approved?" — and a name alone
 * cannot answer it.
 */
@Composable
private fun DriverCard(
    registration: String?,
    driverName: String?,
    selfie: android.graphics.Bitmap?,
    compact: Boolean = false,
    modifier: Modifier = Modifier,
) {
    GlassCard(modifier, contentPadding = if (compact) 10.dp else 14.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            /*
             * Rendered from bytes the terminal fetched with its own credential.
             * The session's `selfieUrl` points at the media endpoint, which
             * authenticates a person rather than a device: the tablet knew that
             * URL and was refused at it every time, so the cab screen showed a
             * name and no face.
             */
            if (selfie != null) {
                Image(
                    bitmap = selfie.asImageBitmap(),
                    contentDescription = "Arrival photo of ${driverName ?: "the driver"}",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(if (compact) 42.dp else 52.dp)
                        .clip(CircleShape)
                        .background(MaterialTheme.colorScheme.surfaceVariant),
                )
                Spacer(Modifier.width(if (compact) 10.dp else 14.dp))
            }

            Column(Modifier.weight(1f)) {
                Text(
                    driverName ?: "No driver signed on",
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 1,
                )
                Text(
                    registration ?: "SAARTHI",
                    style = MaterialTheme.typography.bodyMedium,
                    fontFamily = FontFamily.Monospace,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    softWrap = false,
                )
            }
        }
    }
}

/**
 * What sits on the map itself: who this is, whether the link is live, and where
 * to turn next.
 *
 * Only navigation and identity are overlaid. A map with six floating panels on
 * it is a map you cannot see, which is why everything else moved to the cards.
 */
@Composable
private fun MapPanel(
    state: TerminalViewModel.UiState,
    route: RouteDto?,
    navigation: TerminalViewModel.NavigationUi,
    moving: Boolean,
    followVehicle: Boolean,
    /** Bumped to ask the map to frame the whole route once. */
    frameRouteRequest: Int,
    /** Whether spoken turn instructions are silenced. */
    guidanceMuted: Boolean,
    onToggleGuidance: () -> Unit,
    /** The driver pressed Start on a previewed route. */
    onStartNavigation: () -> Unit,
    /** Clock and battery ride here when the bar has no room for them. */
    showStatus: Boolean,
    /** Edge to edge, with no frame — the driver asked for the whole map. */
    fullBleed: Boolean,
    onToggleExpand: () -> Unit,
    onRecentre: () -> Unit,
    onPanned: () -> Unit,
    onCancelRoute: () -> Unit,
    onOpenAdmin: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val clock by produceState(initialValue = formatClock()) {
        while (true) {
            value = formatClock()
            delay(20_000)
        }
    }

    val shape = RoundedCornerShape(Radius.xl)
    Box(
        modifier.then(
            // The frame. Dropped in full-bleed, where rounded corners would cut
            // into a map the driver has just asked to see more of.
            if (fullBleed) {
                Modifier
            } else {
                Modifier.clip(shape).border(1.dp, MaterialTheme.colorScheme.outline, shape)
            },
        ),
    ) {
        // Inside the panel, so the map is bounded by it — and inside the
        // backdrop, so the overlays that float on the map can blur it.
        GlassBackdrop(Modifier.fillMaxSize()) {
            TerminalMap(
                position = state.telemetry.position,
                headingDegrees = state.telemetry.value(Metric.HEADING),
                driving = moving,
                // Remembered against the route, so the map's update path is not
                // handed a freshly-allocated list of several thousand pairs on
                // every recomposition — the clock alone would rebuild it three
                // times a minute.
                routeGeometry = remember(route) {
                    route?.geometry?.map { it.latitude to it.longitude } ?: emptyList()
                },
                destination = route?.destination?.let { it.latitude to it.longitude },
                followVehicle = followVehicle,
                onUserPannedMap = onPanned,
                navigating = navigation.guiding,
                previewingRoute = navigation.previewing,
                frameRouteRequest = frameRouteRequest,
                vehicleType = state.server?.vehicle?.vehicleType,
                modifier = Modifier.fillMaxSize(),
            )
        }

        /*
         * A scrim only where the overlays sit, so the middle of the map stays as
         * legible as the basemap drew it.
         */
        val dark = LocalDarkCockpit.current
        val scrim = if (dark) Color.Black else Color.White
        Box(
            Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        0f to scrim.copy(alpha = if (dark) 0.5f else 0.4f),
                        0.28f to Color.Transparent,
                        0.7f to Color.Transparent,
                        1f to scrim.copy(alpha = if (dark) 0.55f else 0.42f),
                    ),
                ),
        )

        Column(
            Modifier
                .align(Alignment.TopStart)
                .padding(if (fullBleed) 0.dp else 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            GlassCard(modifier = Modifier.wrapContentWidth(), contentPadding = 0.dp) {
                Row(
                    Modifier.padding(horizontal = 14.dp, vertical = 9.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        state.registration ?: "SAARTHI",
                        style = MaterialTheme.typography.titleMedium,
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                    )
                    Spacer(Modifier.width(10.dp))
                    LivePulse(
                        active = !state.offline,
                        tone = if (state.offline) StatusTone.WARN else StatusTone.GOOD,
                    )
                    if (showStatus) {
                        Spacer(Modifier.width(12.dp))
                        Text(
                            clock,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                        )
                        state.server?.health?.batteryPercent?.let { battery ->
                            Spacer(Modifier.width(8.dp))
                            Text(
                                "$battery%",
                                style = MaterialTheme.typography.labelMedium,
                                maxLines = 1,
                                color = if (battery <= 15) {
                                    SaarthiWarning
                                } else {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                },
                            )
                        }
                        // No diagnostics shortcut on a driver's own phone.
                        if (CoreConfig.host == CoreConfig.Host.TERMINAL) {
                            IconButton(onClick = onOpenAdmin, modifier = Modifier.size(34.dp)) {
                                Icon(
                                    Icons.Rounded.Build,
                                    contentDescription = "Terminal diagnostics",
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                        }
                    }
                }
            }

            AnimatedVisibility(
                visible = state.offline || state.pendingUploads > 0,
                enter = panelEnter(),
                exit = panelExit(),
            ) {
                ConnectionBanner(offline = state.offline, pendingUploads = state.pendingUploads)
            }

            // Navigation survives the expand toggle. Clearing the panels is a
            // request for a clearer map, not for fewer instructions.
            //
            // Only once the driver has started, though: a previewed route has no
            // next turn to show, and the preview card at the foot of the map is
            // already saying everything there is to say about it.
            AnimatedVisibility(
                visible = navigation.guiding,
                enter = panelEnter(),
                exit = panelExit(),
            ) {
                route?.let { current ->
                    NavigationBanner(
                        route = current,
                        navigation = navigation,
                        guidanceMuted = guidanceMuted,
                        onToggleGuidance = onToggleGuidance,
                        onCancel = onCancelRoute,
                        modifier = Modifier.widthIn(max = 440.dp),
                    )
                }
            }
        }

        // Hidden while a route is being previewed: the camera is deliberately
        // showing the whole journey there, so offering to recentre it on the
        // vehicle is offering to undo what the driver just asked for.
        /*
         * Expand, on the map rather than in a menu.
         *
         * It went missing when the bottom bar became a drawer: a control that
         * acts on the map had been filed with the destinations, and the drawer
         * then swallowed it. It belongs on the thing it acts on, in the corner
         * every map application puts it.
         */
        FloatingCircle(
            icon = if (fullBleed) Icons.Rounded.CloseFullscreen else Icons.Rounded.OpenInFull,
            description = if (fullBleed) "Show the instruments" else "Expand the map",
            onClick = onToggleExpand,
            size = 48.dp,
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(12.dp),
        )

        AnimatedVisibility(
            visible = !followVehicle && !navigation.previewing,
            enter = panelEnter(),
            exit = panelExit(),
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(12.dp),
        ) {
            FloatingCircle(
                icon = Icons.Rounded.MyLocation,
                description = "Centre the map on this vehicle",
                onClick = onRecentre,
            )
        }

        /*
         * The foot of the map says one of two things.
         *
         * Before Start: what this journey would be, and the button that begins
         * it. After Start: what is left of it. They share a corner because they
         * are the same question at two moments, and because a driver's thumb
         * already goes there.
         */
        AnimatedVisibility(
            visible = navigation.previewing,
            enter = panelEnter(),
            exit = panelExit(),
            modifier = Modifier
                .align(Alignment.BottomStart)
                .padding(12.dp),
        ) {
            route?.let { current ->
                RoutePreviewCard(
                    route = current,
                    onStart = onStartNavigation,
                    onDismiss = onCancelRoute,
                    modifier = Modifier.widthIn(max = 420.dp),
                )
            }
        }

        AnimatedVisibility(
            visible = navigation.guiding,
            enter = panelEnter(),
            exit = panelExit(),
            modifier = Modifier
                .align(Alignment.BottomStart)
                .padding(12.dp),
        ) {
            route?.let { current ->
                TripSummaryBar(
                    route = current,
                    navigation = navigation,
                    onCancel = onCancelRoute,
                )
            }
        }

        /*
         * Speed, kept on the map when everything else has gone.
         *
         * Clearing the panels is a request for a bigger map, not a request to
         * stop being told how fast the vehicle is going — and speed is the one
         * reading a moving vehicle cannot do without. It appears here only in
         * full-bleed, because otherwise the vehicle card is already showing it.
         */
        AnimatedVisibility(
            visible = fullBleed,
            enter = panelEnter(),
            exit = panelExit(),
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(start = 12.dp, end = 12.dp, bottom = 12.dp),
        ) {
            SpeedPill(
                speedKph = state.telemetry.value(Metric.SPEED),
                simulated = state.telemetry.isSimulated(Metric.SPEED),
            )
        }
    }
}

/** Speed alone, for a screen the driver has cleared down to the map. */
@Composable
private fun SpeedPill(speedKph: Double?, simulated: Boolean) {
    GlassCard(modifier = Modifier.wrapContentWidth(), contentPadding = 0.dp) {
        Row(
            Modifier.padding(horizontal = 18.dp, vertical = 10.dp),
            verticalAlignment = Alignment.Bottom,
        ) {
            Text(
                speedKph?.toInt()?.toString() ?: "-",
                style = MaterialTheme.typography.displaySmall,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
            )
            Spacer(Modifier.width(6.dp))
            Text(
                "km/h",
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(bottom = 6.dp),
            )
            if (simulated) {
                Spacer(Modifier.width(8.dp))
                Box(
                    Modifier
                        .padding(bottom = 12.dp)
                        .size(8.dp)
                        .clip(CircleShape)
                        .background(SaarthiWarning),
                )
            }
        }
    }
}

@Composable
private fun AssistantCard(
    answer: String,
    transcript: String?,
    caveats: List<String>,
    onDismiss: () -> Unit,
) {
    GlassCard(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onDismiss),
        contentPadding = 14.dp,
    ) {
        transcript?.let {
            Text(
                "“$it”",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(6.dp))
        }
        Text(answer, style = MaterialTheme.typography.titleMedium)
        // Caveats are shown, not summarised away. A tool that had to cap or skip
        // something said so, and the driver is the person who needs to know.
        caveats.forEach { caveat ->
            Spacer(Modifier.height(6.dp))
            Text(caveat, style = MaterialTheme.typography.bodyMedium, color = SaarthiWarning)
        }
    }
}

@Composable
private fun EmergencyRaisedCard(reference: String) {
    Surface(
        color = SaarthiDanger,
        shape = RoundedCornerShape(Radius.xl),
        shadowElevation = 10.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(Gutter)) {
            Text(
                "Emergency raised · $reference",
                style = MaterialTheme.typography.titleMedium,
                color = Color.White,
            )
            Text(
                "Your fleet and nearby responders have been alerted. Stay where you are if it is safe.",
                style = MaterialTheme.typography.bodyMedium,
                color = Color.White.copy(alpha = 0.92f),
            )
        }
    }
}

/** The one thing standing between a completed safety check and a trip. */
@Composable
private fun StartTripCard(compact: Boolean = false, onStart: () -> Unit) {
    Surface(
        onClick = onStart,
        shape = RoundedCornerShape(Radius.xl),
        color = SaarthiSuccess.copy(alpha = 0.94f),
        shadowElevation = 8.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            Modifier.padding(if (compact) 10.dp else 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Rounded.PlayArrow, contentDescription = null, tint = Color.White)
            Spacer(Modifier.width(10.dp))
            Column {
                Text(
                    "Safety check complete",
                    style = MaterialTheme.typography.titleMedium,
                    color = Color.White,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                )
                // The second line is the call to action, and the rail is short:
                // dropping it there keeps the driver card from being pushed
                // under the bar, and the card is a button either way.
                if (!compact) {
                    Text(
                        "Tap to start your trip",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color.White.copy(alpha = 0.9f),
                    )
                }
            }
        }
    }
}

/**
 * A newer build, and what the driver can do about it.
 *
 * One card for the whole sequence rather than a dialog per step. A driver
 * glances at this screen; a modal that has to be dismissed before the map comes
 * back is the wrong shape for something entirely optional.
 *
 * The wording avoids "version" and "APK". What a driver needs to know is that
 * there is a newer Saarthi, roughly how big it is, and that the vehicle will be
 * unavailable for a minute — everything else belongs in the office.
 */
@Composable
private fun UpdateCard(
    state: UpdateManager.State,
    onDownload: () -> Unit,
    onInstall: () -> Unit,
    onDismiss: () -> Unit,
) {
    val offer = when (state) {
        is UpdateManager.State.Available -> state.offer
        is UpdateManager.State.Downloading -> state.offer
        is UpdateManager.State.Ready -> state.offer
        is UpdateManager.State.Installing -> state.offer
        is UpdateManager.State.Failed -> state.offer
        UpdateManager.State.Idle -> null
    } ?: return

    SolidCard(Modifier.fillMaxWidth(), contentPadding = 14.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(
                Icons.Rounded.Download,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
            )
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    if (offer.mandatory) "Required update" else "Update available",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    // Megabytes, not bytes: the figure exists so a driver on a
                    // metered SIM can decide, and nobody decides in bytes.
                    "Saarthi ${offer.versionName} · ${offer.sizeBytes / 1_000_000} MB",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            // A required update has no dismiss. The manager refuses it too, so
            // hiding the control here is presentation agreeing with policy
            // rather than being the policy.
            if (!offer.mandatory && state !is UpdateManager.State.Downloading) {
                IconButton(onClick = onDismiss) {
                    Icon(Icons.Rounded.Close, contentDescription = "Not now")
                }
            }
        }

        offer.notes?.takeIf { it.isNotBlank() }?.let { notes ->
            Spacer(Modifier.height(8.dp))
            Text(
                notes,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 3,
            )
        }

        Spacer(Modifier.height(12.dp))

        when (state) {
            is UpdateManager.State.Available -> {
                Button(onClick = onDownload, modifier = Modifier.fillMaxWidth()) {
                    Text("Download")
                }
            }

            is UpdateManager.State.Downloading -> {
                // Determinate only when the length is known. A progress bar that
                // is guessing is worse than one that admits it is waiting.
                if (state.fraction != null) {
                    LinearProgressIndicator(
                        progress = { state.fraction },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "Downloading - ${(state.fraction * 100).toInt()}%",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                } else {
                    LinearProgressIndicator(Modifier.fillMaxWidth())
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "Downloading…",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            is UpdateManager.State.Ready -> {
                Button(onClick = onInstall, modifier = Modifier.fillMaxWidth()) {
                    Text("Install now")
                }
                Spacer(Modifier.height(6.dp))
                // Said before it happens, not discovered afterwards: the app
                // closes and reopens, and a driver who was not told assumes it
                // crashed.
                Text(
                    "Saarthi will close and reopen. Do this while parked.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            is UpdateManager.State.Installing -> {
                LinearProgressIndicator(Modifier.fillMaxWidth())
                Spacer(Modifier.height(6.dp))
                Text(
                    "Installing - confirm on screen when Android asks.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            is UpdateManager.State.Failed -> {
                Text(
                    state.reason,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.error,
                )
                Spacer(Modifier.height(8.dp))
                Button(onClick = onDownload, modifier = Modifier.fillMaxWidth()) {
                    Text("Try again")
                }
            }

            UpdateManager.State.Idle -> Unit
        }
    }
}

/**
 * The bar along the foot, and the reason the rest of the screen can rearrange
 * itself freely.
 *
 * It is the one thing that never moves: the same controls in the same order
 * whether the truck is parked in a yard, doing 60 on a highway, or the screen
 * has been turned sideways. Android Auto puts its launcher, its assistant and
 * its status cluster exactly here for exactly that reason — a driver's hand
 * learns the position once.
 *
 * Left to right: clear the screen, ask the assistant, the destinations, then
 * SOS and the clock. SOS sits inside the bar rather than floating over the map,
 * because a control that hovers above the layout eventually lands on top of
 * something — which is precisely what it did.
 */
@Composable
private fun CockpitBar(
    modifier: Modifier = Modifier,
    moving: Boolean,
    tripActive: Boolean,
    sosArmed: Boolean,
    clockBattery: Int?,
    offline: Boolean,
    showStatus: Boolean,
    expandMap: Boolean,
    onToggleExpand: () -> Unit,
    onSos: () -> Unit,
    onServices: () -> Unit,
    onVehicle: () -> Unit,
    onFuelNearby: () -> Unit,
    onSignOff: () -> Unit,
    onOpenAdmin: () -> Unit,
) {
    // Re-read every twenty seconds, not every second. A cockpit clock shows
    // hours and minutes, and waking the composition sixty times more often than
    // the display can change is battery spent on nothing.
    val clock by produceState(initialValue = formatClock()) {
        while (true) {
            value = formatClock()
            delay(20_000)
        }
    }

    GlassCard(modifier, contentPadding = 8.dp) {
        Row(
            Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            /*
             * The tiles share whatever is left after SOS.
             *
             * Fixed 52dp each, five of them plus a 64dp emergency button and the
             * gaps between, came to 376dp on a 336dp phone — so SOS was pushed
             * off the right edge and rendered as a red sliver. Weighting the
             * tiles means the row fits at any width, and the one control that
             * must never be missing keeps its full size.
             */
            ActionTile(
                icon = if (expandMap) Icons.Rounded.CloseFullscreen else Icons.Rounded.OpenInFull,
                label = if (expandMap) "Show the instruments" else "Expand the map",
                modifier = Modifier.weight(1f),
                onClick = onToggleExpand,
            )

            if (moving) {
                // Moving: one destination, and it is fuel. A driver at speed
                // asking for anything else should be asking out loud.
                ActionTile(
                    Icons.Rounded.LocalGasStation,
                    "Fuel nearby",
                    Modifier.weight(1f),
                    onFuelNearby,
                )
            } else {
                ActionTile(Icons.Rounded.Storefront, "Services", Modifier.weight(1f), onServices)
                ActionTile(Icons.Rounded.DirectionsCar, "Vehicle", Modifier.weight(1f), onVehicle)
                ActionTile(
                    Icons.Rounded.Logout,
                    if (tripActive) "End trip" else "Sign off",
                    Modifier.weight(1f),
                    onSignOff,
                )
            }

            if (showStatus) Spacer(Modifier.weight(0.4f))

            SosButton(armed = sosArmed, onClick = onSos)

            if (!showStatus) return@Row

            Spacer(Modifier.width(4.dp))

            Column(horizontalAlignment = Alignment.End) {
                Text(
                    clock,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                )
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (offline) {
                        Text(
                            "offline",
                            style = MaterialTheme.typography.labelMedium,
                            color = SaarthiWarning,
                        )
                        Spacer(Modifier.width(6.dp))
                    }
                    clockBattery?.let { battery ->
                        Text(
                            "$battery%",
                            style = MaterialTheme.typography.labelMedium,
                            maxLines = 1,
                            color = if (battery <= 15) {
                                SaarthiWarning
                            } else {
                                MaterialTheme.colorScheme.onSurfaceVariant
                            },
                        )
                    }
                }
            }

            if (!moving) {
                IconButton(onClick = onOpenAdmin, modifier = Modifier.size(36.dp)) {
                    Icon(
                        Icons.Rounded.Build,
                        contentDescription = "Terminal diagnostics",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(20.dp),
                    )
                }
            }
        }
    }
}

private fun formatClock(): String =
    SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())

// ---------------------------------------------------------------------------
// Motion
// ---------------------------------------------------------------------------

/**
 * How a panel arrives.
 *
 * A spring, and a rise from below rather than a dissolve: the panels live at the
 * bottom of the screen, so entering from there is the direction they would move
 * if they were objects. Enough that a driver catches the arrival in peripheral
 * vision without being pulled to look at it.
 *
 * Under reduced motion it becomes an instant cut. Not a slower animation — the
 * point of that setting is that nothing moves on its own, and a gentler slide is
 * still a slide.
 */
@Composable
private fun panelEnter(): EnterTransition {
    if (LocalReducedMotion.current) return EnterTransition.None
    return fadeIn(tween(220)) +
        slideInVertically(
            spring(dampingRatio = Spring.DampingRatioLowBouncy, stiffness = Spring.StiffnessMedium),
        ) { height -> height / 4 }
}

@Composable
private fun panelExit(): ExitTransition {
    if (LocalReducedMotion.current) return ExitTransition.None
    return fadeOut(tween(160)) + slideOutVertically(tween(200)) { height -> height / 4 }
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

/** A round control that floats on the map. */
@Composable
private fun FloatingCircle(
    icon: ImageVector,
    description: String,
    onClick: () -> Unit,
    size: Dp = TouchTarget,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = MaterialTheme.colorScheme.surface,
        shadowElevation = 8.dp,
        modifier = modifier.size(size),
    ) {
        Box(contentAlignment = Alignment.Center) {
            Icon(icon, contentDescription = description, tint = MaterialTheme.colorScheme.primary)
        }
    }
}

/**
 * One destination in the bottom bar.
 *
 * Sized to [TouchTarget] rather than to its label, because it is pressed by a
 * hand that the eyes using it are not watching.
 */
@Composable
private fun CockpitAction(
    icon: ImageVector,
    label: String,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    var pressed by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = if (pressed && !LocalReducedMotion.current) 0.94f else 1f,
        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy),
        label = "action-press",
    )

    LaunchedEffect(pressed) {
        if (pressed) {
            delay(120)
            pressed = false
        }
    }

    Surface(
        modifier = modifier
            .height(TouchTarget)
            .graphicsLayer(scaleX = scale, scaleY = scale),
        onClick = {
            pressed = true
            onClick()
        },
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
        ) {
            Icon(
                icon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(20.dp),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                label,
                style = MaterialTheme.typography.labelLarge,
                maxLines = 1,
                softWrap = false,
            )
        }
    }
}

/**
 * One destination in the bar.
 *
 * Icon only, and sized to a hand the eyes are not watching. Labels cost roughly
 * three times the width and bought nothing a driver needed: these are the same
 * few destinations on every shift, and the icon is what the hand aims at. The
 * label survives as the content description, so dropping the word from the
 * screen does not drop it from the accessibility tree.
 */
@Composable
private fun ActionTile(
    icon: ImageVector,
    label: String,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    var pressed by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = if (pressed && !LocalReducedMotion.current) 0.92f else 1f,
        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy),
        label = "tile-press",
    )

    LaunchedEffect(pressed) {
        if (pressed) {
            delay(120)
            pressed = false
        }
    }

    Surface(
        modifier = modifier
            .height(52.dp)
            .graphicsLayer(scaleX = scale, scaleY = scale),
        onClick = {
            pressed = true
            onClick()
        },
        shape = RoundedCornerShape(Radius.md),
        color = MaterialTheme.colorScheme.surfaceVariant,
    ) {
        Box(contentAlignment = Alignment.Center) {
            Icon(
                icon,
                contentDescription = label,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(24.dp),
            )
        }
    }
}

/**
 * The emergency control (specification section 36).
 *
 * Always present, in every layout — including with the panels cleared — at the
 * same place on the screen. A driver reaching for it in an emergency should not
 * have to look for it.
 *
 * Two taps rather than one. A large red button on a screen mounted beside a gear
 * lever gets pressed by a coat sleeve, and a false emergency costs a responder a
 * journey and teaches a fleet to distrust the alarm. Arming is the first tap and
 * firing is a deliberate second one; the voice path skips this entirely, because
 * somebody who has said "Hey Saarthi, SOS" out loud has already been deliberate.
 */
@Composable
private fun SosButton(armed: Boolean, onClick: () -> Unit) {
    // Grows while armed, so a control waiting for a second tap looks like it is
    // waiting rather than like it ignored the first.
    val scale by animateFloatAsState(
        targetValue = if (armed && !LocalReducedMotion.current) 1.08f else 1f,
        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy),
        label = "sos-armed",
    )

    Surface(
        modifier = Modifier
            .size(TouchTarget)
            .graphicsLayer(scaleX = scale, scaleY = scale)
            .clip(CircleShape)
            .clickable(onClick = onClick),
        shape = CircleShape,
        color = if (armed) SaarthiDanger else SaarthiDanger.copy(alpha = 0.92f),
        border = if (armed) {
            androidx.compose.foundation.BorderStroke(3.dp, Color.White)
        } else {
            null
        },
        shadowElevation = 10.dp,
    ) {
        Box(contentAlignment = Alignment.Center) {
            Icon(
                Icons.Rounded.Sos,
                contentDescription = if (armed) "Confirm emergency" else "Emergency",
                tint = Color.White,
                modifier = Modifier.size(30.dp),
            )
        }
    }
}

@Composable
private fun SosConfirmation(onConfirm: () -> Unit, onCancel: () -> Unit) {
    Surface(
        color = SaarthiDanger,
        shape = RoundedCornerShape(20.dp),
        shadowElevation = 12.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(Gutter)) {
            Text(
                "Raise an emergency?",
                style = MaterialTheme.typography.titleLarge,
                color = Color.White,
            )
            Text(
                "Your fleet, nearby Saarthi vehicles and your truck association will be alerted with your location.",
                style = MaterialTheme.typography.bodyMedium,
                color = Color.White.copy(alpha = 0.92f),
            )
            Spacer(Modifier.height(14.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Surface(
                    modifier = Modifier
                        .weight(1f)
                        .height(TouchTarget)
                        .clickable(onClick = onCancel),
                    shape = RoundedCornerShape(12.dp),
                    color = Color.White.copy(alpha = 0.2f),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            "Cancel",
                            color = Color.White,
                            style = MaterialTheme.typography.titleMedium,
                        )
                    }
                }
                Surface(
                    modifier = Modifier
                        .weight(1f)
                        .height(TouchTarget)
                        .clickable(onClick = onConfirm),
                    shape = RoundedCornerShape(12.dp),
                    color = Color.White,
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            "Raise emergency",
                            color = SaarthiDanger,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
            }
        }
    }
}

private fun fuelTone(value: Double?): StatusTone = when {
    value == null -> StatusTone.NEUTRAL
    value <= 8 -> StatusTone.CRITICAL
    value <= 20 -> StatusTone.WARN
    else -> StatusTone.NEUTRAL
}

private fun coolantTone(value: Double?): StatusTone = when {
    value == null -> StatusTone.NEUTRAL
    value >= 108 -> StatusTone.CRITICAL
    value >= 100 -> StatusTone.WARN
    else -> StatusTone.NEUTRAL
}
