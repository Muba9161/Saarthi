package com.saarthi.vahak

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.provider.Settings
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.lifecycleScope
import com.saarthi.core.ui.LocalReducedMotion
import com.saarthi.design.SaarthiTheme
import com.saarthi.driver.data.SharedDestinationReader
import com.saarthi.driver.ui.DriverViewModel
import com.saarthi.owner.push.Push
import com.saarthi.owner.ui.common.Words
import com.saarthi.phone.AppLockSession
import com.saarthi.phone.Language
import com.saarthi.phone.LockScreen
import kotlinx.coroutines.launch

/**
 * Vahak's only activity: the language, the lock and the links that open the
 * app, whoever is signed in. What is on show is [VahakRoot]'s to decide.
 *
 * One activity because this is one continuous surface: a back stack would let
 * a driver press Back out of an approved session into the scanner, which would
 * mean nothing to the fleet that approved them.
 *
 * A `FragmentActivity` rather than a `ComponentActivity` for one reason: the
 * system biometric prompt behind App lock attaches to a fragment manager.
 */
class VahakActivity : FragmentActivity() {

    private val app: VahakApp get() = application as VahakApp

    private val driver: DriverViewModel by viewModels()

    /** Locked until the person proves it is them: only while App lock is on and somebody is signed in. */
    private var locked by mutableStateOf(false)

    /** When the app last went to the background, to lock again after a while away. */
    private var backgroundedAt = 0L

    /** The chosen language, before anything reads a resource. */
    override fun attachBaseContext(newBase: Context) {
        super.attachBaseContext(Language.wrap(newBase))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Words outside a screen (messages, notifications) in the language just chosen.
        Words.bind(this)
        enableEdgeToEdge()
        handOverFromSystemSplash()
        // Rebuilt in place (a new language, say): still unlocked if it was. A new
        // process always asks; see AppLockSession.
        locked = shouldLock() && !AppLockSession.unlocked
        // Only what launched the app: a rebuilt activity still carries the intent it already acted on.
        if (savedInstanceState == null) openedWith(intent)

        // The phone's own "remove animations" switch, which the design honours everywhere.
        val reducedMotion = app.settings.reducedMotion || runCatching {
            Settings.Global.getFloat(contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
        }.getOrDefault(false)

        // Made before the lock is checked, so the session restores while the
        // person is still at the fingerprint prompt and the app is ready the
        // moment they are through it.
        val driverModel = driver
        setContent {
            val appearance by app.phone.appearance.collectAsStateWithLifecycle()
            SaarthiTheme(appearance = appearance, reducedMotion = reducedMotion) {
                CompositionLocalProvider(LocalReducedMotion provides reducedMotion) {
                    if (locked) {
                        LockScreen(
                            name = signedInName(),
                            onUnlocked = {
                                AppLockSession.unlocked = true
                                locked = false
                            },
                        )
                    } else {
                        VahakRoot(app, driverModel)
                    }
                }
            }
        }
    }

    /**
     * Android shows its own splash until the first frame here is ready. The
     * app's opens on that same picture, so the system's goes at once rather than
     * fading over the start of it, and the window behind turns to the night the
     * rest of the app is drawn on.
     */
    private fun handOverFromSystemSplash() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) splashScreen.setOnExitAnimationListener { it.remove() }
        window.setBackgroundDrawableResource(R.color.vahak_night)
    }

    /** `singleTask`: every later link, share or notification arrives here rather than in a second copy of the app. */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        openedWith(intent)
    }

    override fun onStop() {
        super.onStop()
        backgroundedAt = SystemClock.elapsedRealtime()
    }

    override fun onStart() {
        super.onStart()
        val away = SystemClock.elapsedRealtime() - backgroundedAt
        if (backgroundedAt > 0 && away > RELOCK_AFTER_MS && shouldLock()) {
            AppLockSession.unlocked = false
            locked = true
        }
    }

    private fun shouldLock(): Boolean =
        app.phone.appLock.value &&
            (app.owner.session.account.value != null || app.driver.account.account.value != null)

    /**
     * Act on what opened the app: a push or a live-ride link, held until the
     * owner's screens can show it, or a place another app sent, held until the
     * driver can start for it.
     */
    private fun openedWith(intent: Intent?) {
        val link = linkIn(intent)
        if (link != null) {
            if (onlyDriverSignedIn()) openInBrowser(intent?.data) else Push.openLink(link)
            return
        }
        lifecycleScope.launch {
            SharedDestinationReader.read(intent)?.let(app.driver.sharedDestinations::offer)
        }
    }

    /**
     * The in-app link an intent carries: a push's `actionUrl`, or the path of a
     * live-ride link opened from WhatsApp (`https://vahak.vorldxsaarthi.com/live/…`),
     * which resolves exactly as the alert telling the family about it does.
     */
    private fun linkIn(intent: Intent?): String? {
        intent ?: return null
        intent.getStringExtra(Push.EXTRA_LINK)?.let { return it }
        val path = intent.data?.takeIf { intent.action == Intent.ACTION_VIEW }?.path ?: return null
        return path.takeIf { it.startsWith(LIVE_RIDE_PATH) && it.length > LIVE_RIDE_PATH.length }
    }

    /** The first name of whoever is signed in, on either side. */
    private fun signedInName(): String =
        app.owner.session.account.value?.firstName
            ?: app.driver.account.account.value?.name?.trim()?.substringBefore(' ').orEmpty()

    private fun onlyDriverSignedIn(): Boolean =
        app.owner.session.account.value == null && app.driver.account.account.value != null

    /**
     * A family member's ride, opened by somebody signed in as a driver: this app
     * has no screen for it there, and the website does. Addressed to the browser
     * itself, because an ordinary view of the link would come straight back here.
     */
    private fun openInBrowser(uri: Uri?) {
        uri ?: return
        runCatching { startActivity(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_BROWSER).setData(uri)) }
    }

    private companion object {
        /** A glance at another app does not lock; a minute away does. */
        const val RELOCK_AFTER_MS = 60_000L

        /** Where a live-ride link points on the site; the manifest claims it for this app. */
        const val LIVE_RIDE_PATH = "/live/"
    }
}
