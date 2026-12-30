package com.saarthi.driver

import android.app.Activity
import android.app.Application
import android.content.Context
import com.saarthi.core.SaarthiApp
import com.saarthi.core.data.EventOutbox
import com.saarthi.core.data.TerminalIdentityStore
import com.saarthi.core.data.TerminalRepository
import com.saarthi.core.data.TerminalSettings
import com.saarthi.core.network.RealtimeClient
import com.saarthi.core.telemetry.TelemetryHub
import com.saarthi.driver.data.DriverAccountStore
import com.saarthi.driver.data.DriverPreferences
import com.saarthi.driver.festive.FestiveLooks
import com.saarthi.core.festive.FestiveCalendarSource
import com.saarthi.core.data.OfflineMaps
import com.saarthi.core.data.PaperCache
import com.saarthi.core.video.LiveCamera
import com.saarthi.driver.video.DriverLiveCamera
import com.saarthi.driver.data.QuickLoginStore
import com.saarthi.driver.data.SharedDestinationInbox
import com.saarthi.driver.network.DriverApi
import com.saarthi.driver.network.OwnerSide
import com.saarthi.driver.update.AppUpdates
import com.saarthi.core.update.PublicAppUpdates
import com.saarthi.phone.PhonePreferences
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

/**
 * The driver's side of Vahak: the long-lived objects behind a driver's screens.
 *
 * The same graph the fitted terminal builds, plus the two things only a phone
 * has: the driver's own signed-in account, and the client that speaks to Saarthi
 * as a person rather than as a device.
 *
 * Holding both credentials at once is the design, not an accident. The person is
 * who the fleet approves; the device is what reports telemetry. Keeping them
 * separate here is what lets the whole cockpit, written once in `:core`, run
 * unchanged on a phone that a driver signed into and a tablet that a fitter
 * paired.
 *
 * Made by the application and lazy throughout, so a phone an owner uses never
 * builds a driver's telemetry it has no use for.
 */
class DriverApp(
    private val application: Application,
    override val mainActivity: Class<out Activity>,
    override val notificationIcon: Int,
    /** Where an account that is not a driver's goes. */
    val ownerSide: OwnerSide,
) : SaarthiApp {

    override val scope: CoroutineScope by lazy {
        CoroutineScope(SupervisorJob() + Dispatchers.Default)
    }

    override val identity: TerminalIdentityStore by lazy { TerminalIdentityStore(application) }
    override val settings: TerminalSettings by lazy { TerminalSettings(application) }
    override val outbox: EventOutbox by lazy { EventOutbox(application) }
    override val telemetry: TelemetryHub by lazy { TelemetryHub(application, scope) }

    override val repository: TerminalRepository by lazy {
        TerminalRepository(
            context = application,
            identity = identity,
            settings = settings,
            outbox = outbox,
            telemetry = telemetry,
            scope = scope,
        )
    }

    override val realtime: RealtimeClient by lazy {
        RealtimeClient(repository.api, identity, scope)
    }

    /** Who is signed in, and the credential that keeps them signed in. */
    val account: DriverAccountStore by lazy { DriverAccountStore(application) }

    /** Saarthi, spoken to as a person: sign-in, scanning, approval. */
    val driverApi: DriverApi by lazy { DriverApi(settings.apiUrl, account) }

    /**
     * Vahak's own updates, from the release routes the website uses.
     *
     * Here rather than on a screen so a download survives moving around the app.
     */
    val updates: AppUpdates by lazy {
        AppUpdates(application, scope, PublicAppUpdates({ settings.apiUrl }, "driver-app/public"))
    }

    /**
     * The retired Saarthi Quick Login, kept only to open a credential it sealed
     * before App lock replaced it. See `QuickLoginStore`.
     */
    val quickLogin: QuickLoginStore by lazy { QuickLoginStore(application) }

    /**
     * Somewhere a driver was sent, waiting to be acted on.
     *
     * Held on the application rather than in the activity because a share can
     * land while the driver is still signing in or waiting for their fleet to
     * approve them — and a destination dropped because the app was not ready is
     * a destination the driver has to go and find in another app.
     */
    val sharedDestinations = SharedDestinationInbox()

    /**
     * The driver's papers, held on this phone for a checkpoint with no signal.
     *
     * Present here and null on the tablet, which is the whole distinction: a
     * document wallet is something a person carries and produces on demand, and
     * a tablet bolted to a lorry is shared between drivers. A licence cached on
     * one would belong to whoever drove last.
     */
    override val papers: PaperCache by lazy { PaperCache(application, repository.api) }

    /**
     * The phone's camera, for the owner to open in Saarthi during an approved
     * shift. Present here and null on the tablet, which carries no encoder.
     */
    override val liveCamera: LiveCamera by lazy { DriverLiveCamera(application, repository.api, scope) }

    /**
     * The map kept for where there is no signal.
     *
     * On the application rather than a screen: a download runs for minutes and
     * must survive the driver moving between the cockpit and the dashboard.
     */
    val offlineMaps: OfflineMaps by lazy { OfflineMaps(application) }

    /** The instruments and "Hey Saarthi" switches: choices only a driver has. */
    val preferences: DriverPreferences by lazy { DriverPreferences(application) }

    /** Appearance, App lock and festive looks: the phone's own, whoever is signed in. */
    val phone: PhonePreferences = PhonePreferences.from(application)

    /** The festival calendar, for Home on festival days. */
    override val festive: FestiveCalendarSource by lazy { FestiveCalendarSource(settings, scope) }

    /** The driver's "Festive looks" choice: on their account when signed in, on this phone otherwise. */
    val festiveLooks: FestiveLooks by lazy { FestiveLooks(account, phone, driverApi, scope) }

    companion object {
        /** The driver's side, from any context in the app. */
        fun from(context: Context): DriverApp = (context.applicationContext as DriverHost).driver
    }
}

/** The application, as the driver's side needs it: the thing that holds [DriverApp]. */
interface DriverHost {
    val driver: DriverApp
}
