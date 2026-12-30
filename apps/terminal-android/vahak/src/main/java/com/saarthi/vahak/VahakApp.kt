package com.saarthi.vahak

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import com.saarthi.core.CoreConfig
import com.saarthi.core.SaarthiApp
import com.saarthi.core.util.DebugLog
import com.saarthi.design.R as DesignR
import com.saarthi.driver.DriverApp
import com.saarthi.driver.DriverHost
import com.saarthi.driver.R as DriverR
import com.saarthi.driver.update.AutoUpdateJob
import com.saarthi.owner.OwnerApp
import com.saarthi.owner.OwnerBuild
import com.saarthi.owner.OwnerHost
import com.saarthi.owner.push.Push
import com.saarthi.owner.ui.common.Words
import com.saarthi.phone.Language
import com.saarthi.phone.PhonePreferences
import org.maplibre.android.MapLibre

/**
 * VorldX Vahak, as one process: the owner's side, the driver's side, and what
 * the shared reporting service needs of either.
 *
 * The two sides never see each other. Each asks the application for its own
 * half, and where one has to reach the other (a sign-in that turns out to be
 * the other's, riding along as an owner) this class hands it a door; see
 * [OwnerSideDoor].
 */
class VahakApp : Application(), SaarthiApp, OwnerHost, DriverHost {

    /** Appearance, App lock and festive looks: the phone's own, whoever is signed in. */
    val phone: PhonePreferences by lazy { PhonePreferences.from(this) }

    override val owner: OwnerApp by lazy {
        OwnerApp(
            application = this,
            build = OwnerBuild(
                apiUrl = BuildConfig.SAARTHI_API_URL,
                versionName = BuildConfig.VERSION_NAME,
                mapStyleUrl = BuildConfig.MAP_STYLE_URL,
                mapStyleUrlLight = BuildConfig.MAP_STYLE_URL_LIGHT,
                firebase = firebase,
                mainActivity = VahakActivity::class.java,
            ),
        )
    }

    override val driver: DriverApp by lazy {
        DriverApp(
            application = this,
            mainActivity = VahakActivity::class.java,
            notificationIcon = DesignR.drawable.ic_notification,
            ownerSide = OwnerSideDoor { owner },
        )
    }

    // What the reporting service, the boot receiver and the car screens ask for: a driver's, always.
    override val scope get() = driver.scope
    override val identity get() = driver.identity
    override val settings get() = driver.settings
    override val outbox get() = driver.outbox
    override val telemetry get() = driver.telemetry
    override val repository get() = driver.repository
    override val realtime get() = driver.realtime
    override val papers get() = driver.papers
    override val liveCamera get() = driver.liveCamera
    override val festive get() = driver.festive
    override val mainActivity get() = driver.mainActivity
    override val notificationIcon get() = driver.notificationIcon

    /** Null in a build that names no Firebase project: push is simply off. */
    private val firebase: Push.Project?
        get() = if (BuildConfig.FIREBASE_APP_ID.isBlank() || BuildConfig.FIREBASE_PROJECT_ID.isBlank()) {
            null
        } else {
            Push.Project(
                appId = BuildConfig.FIREBASE_APP_ID,
                apiKey = BuildConfig.FIREBASE_API_KEY,
                projectId = BuildConfig.FIREBASE_PROJECT_ID,
                senderId = BuildConfig.FIREBASE_SENDER_ID,
            )
        }

    override fun onCreate() {
        super.onCreate()

        /*
         * The shared code's view of which app it is inside: a person's own
         * phone. No kiosk, no developer tools, and no simulated telemetry in
         * any build type, because a made-up reading reaching a fleet's records
         * from somebody's own handset must not be possible.
         */
        CoreConfig.initialise(
            host = CoreConfig.Host.DRIVER,
            // The release pipeline keys on this, so it must be the real
            // package rather than a constant that could drift from it.
            applicationId = BuildConfig.APPLICATION_ID,
            versionName = BuildConfig.VERSION_NAME,
            versionCode = BuildConfig.VERSION_CODE,
            defaultApiUrl = BuildConfig.SAARTHI_API_URL,
            mapStyleUrl = BuildConfig.MAP_STYLE_URL,
            mapStyleUrlLight = BuildConfig.MAP_STYLE_URL_LIGHT,
            debug = BuildConfig.DEBUG,
            developerTools = false,
            allowSimulation = false,
        )

        // Before any map view is inflated. No key: OpenFreeMap needs none.
        MapLibre.getInstance(this)

        // Words for whatever speaks without a screen, such as a push that arrives while the app is closed.
        Words.bind(Language.wrap(this))
        Push.start(this, firebase)
        createReportingChannel()
        AutoUpdateJob.schedule(this)

        DebugLog.info("app", "Vahak ${BuildConfig.VERSION_NAME} starting against ${BuildConfig.SAARTHI_API_URL}")
    }

    /**
     * The channel the reporting service posts to, made before any service can
     * start: a foreground service posting to a channel that does not exist is a
     * crash on Android 14, not a missing notification.
     */
    private fun createReportingChannel() {
        val channel = NotificationChannel(
            SaarthiApp.SERVICE_CHANNEL_ID,
            getString(DriverR.string.service_channel_name),
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = getString(DriverR.string.service_channel_description)
            setShowBadge(false)
        }
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }
}
