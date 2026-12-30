package com.saarthi.driver.update

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.os.Build
import android.os.PowerManager
import android.os.SystemClock
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner
import com.saarthi.core.update.UpdateInstaller
import com.saarthi.core.update.UpdateManager
import com.saarthi.core.update.UpdateManager.State
import com.saarthi.core.update.UpdateSource
import com.saarthi.core.util.DebugLog
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

/**
 * Vahak keeping itself current.
 *
 * Held by the application, not a screen, so a download carries on while the
 * person moves around the app. The shared [UpdateManager] does the work —
 * checksum, no double download, cache sweep — against the public release
 * routes, so the person is offered an update whether they drive, ride along,
 * or are not signed in yet.
 *
 * On Wi-Fi a new build is fetched without a word, and [AutoUpdateJob] puts it
 * in while nobody is using the app. On mobile data, where eighty megabytes is
 * somebody's money, the person is asked: one tap, [start], does everything.
 */
class AppUpdates(
    private val context: Context,
    private val scope: CoroutineScope,
    private val source: UpdateSource,
) {
    private val manager = UpdateManager(context, scope, unattended = true)

    val state: StateFlow<State> = manager.state

    /** Whether the person tapped Update. What they did not ask for neither covers their screen nor reports a problem. */
    @Volatile
    var asked: Boolean = false
        private set

    /** Set by [start]; the build installs itself the moment it is verified. */
    @Volatile
    var installWhenReady: Boolean = false
        private set

    private var lastCheck = 0L

    /** When the app was last put away, or null if nobody has opened it since it started. */
    @Volatile
    private var leftAt: Long? = null

    /** Google Play updates what it installed, and does not allow an app to do it as well. */
    private val updatedByPlay: Boolean by lazy { installerName(context) == PLAY_STORE }

    init {
        UpdateInstaller.observe(context, onConfirm = ::confirm, onFailure = ::installFailed)
        scope.launch {
            state.collect { now ->
                when {
                    asked -> Unit
                    now is State.Available && onFreeNetwork() -> manager.download(source)
                    now is State.Failed -> manager.dismiss()
                }
            }
        }
    }

    /**
     * Ask whether a newer build is published.
     *
     * Throttled, because it is called on every return to the app: once every
     * [CHECK_EVERY_MS] is plenty for something published a few times a month.
     */
    fun check() {
        val now = SystemClock.elapsedRealtime()
        if (updatedByPlay || lastCheck != 0L && now - lastCheck < CHECK_EVERY_MS) return
        lastCheck = now
        manager.check(source)
    }

    /** The Update button: fetch the build, or install it if it is already here. */
    fun start() {
        asked = true
        installWhenReady = true
        markUpdating(context)
        when (state.value) {
            is State.Ready -> manager.install()
            else -> manager.download(source)
        }
    }

    /** Called when the verified build is ready and [start] asked for it. */
    fun install() = manager.install()

    fun dismiss() {
        asked = false
        manager.dismiss()
    }

    /** The app was put away; [updateByItself] gives the person time to come back. */
    fun left() {
        leftAt = SystemClock.elapsedRealtime()
    }

    /**
     * Check, fetch and install with nobody asked, as far as that is right to do.
     *
     * Anything that stops it leaves the build ready, for the card to offer the
     * next time the app is opened.
     */
    suspend fun updateByItself() {
        if (updatedByPlay) return
        lastCheck = SystemClock.elapsedRealtime()
        manager.check(source)?.join()
        if (!onFreeNetwork()) return
        manager.download(source)?.join()

        val offer = (state.value as? State.Ready)?.offer ?: return
        val tries = triesAlone(offer.versionCode)
        if (asked || tries >= MAX_TRIES_ALONE || !unused()) return
        DebugLog.info(TAG, "Updating to ${offer.versionName} while the app is not in use")
        manager.install()?.join()
        // Android has the file now. Counted here, not on its answer, which is lost if the app is closed first;
        // and not sooner, since a phone short of memory may close the app before the file is across.
        // Never fewer than an answer that came at once has already set.
        rememberTriesAlone(offer.versionCode, maxOf(tries + 1, triesAlone(offer.versionCode)))
    }

    /** Android refused the install after the app handed it over. */
    private fun installFailed(reason: String) {
        if (!asked && screenOn()) leaveToPerson()
        installWhenReady = false
        consumeUpdated(context)
        manager.installFailed(reason)
    }

    /** Android wants the person to agree: shown if they are here, left for when they are if not. */
    private fun confirm(dialog: Intent, abandon: () -> Unit) {
        if (asked) {
            context.startActivity(dialog)
            return
        }
        leaveToPerson()
        abandon()
        manager.putBack()
    }

    /**
     * Replacing the app closes it, so only while it is neither open, just left,
     * nor recording a trip or a ride. And only with the screen off: Google or the
     * phone's maker may show a page of their own, which must not land on a map
     * somebody is driving by.
     */
    private fun unused(): Boolean = mayReplaceItself(
        sdk = Build.VERSION.SDK_INT,
        // Given once, in Android's settings, the first time the person taps Update.
        allowed = context.packageManager.canRequestPackageInstalls(),
        open = ProcessLifecycleOwner.get().lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED),
        awayMs = leftAt?.let { SystemClock.elapsedRealtime() - it },
        reporting = reporting(),
        screenOn = screenOn(),
    )

    private fun screenOn(): Boolean = context.getSystemService(PowerManager::class.java).isInteractive

    /** Whether one of the app's own services is showing its notification: a trip, a ride along, a call to the camera. */
    @Suppress("DEPRECATION") // Still answers for the app's own services, which is all this asks.
    private fun reporting(): Boolean =
        context.getSystemService(ActivityManager::class.java).getRunningServices(Int.MAX_VALUE).any { it.foreground }

    private fun onFreeNetwork(): Boolean =
        context.getSystemService(ConnectivityManager::class.java).run { activeNetwork != null && !isActiveNetworkMetered }

    /** Somebody was there and did not want this build put in, or Android wants to hear it from them: only the card asks now. */
    private fun leaveToPerson() {
        val offer = (state.value as? State.Installing)?.offer ?: return
        rememberTriesAlone(offer.versionCode, MAX_TRIES_ALONE)
    }

    private fun triesAlone(versionCode: Int): Int =
        prefs(context).run { if (getInt(KEY_ALONE_VERSION, 0) == versionCode) getInt(KEY_ALONE_TRIES, 0) else 0 }

    private fun rememberTriesAlone(versionCode: Int, tries: Int) {
        prefs(context).edit().putInt(KEY_ALONE_VERSION, versionCode).putInt(KEY_ALONE_TRIES, tries).apply()
    }

    companion object {
        const val CHECK_EVERY_MS = 30 * 60 * 1000L

        /** Long enough that somebody taking a photo or answering a call has come back. */
        internal const val AWAY_MS = 10 * 60 * 1000L

        private const val TAG = "AppUpdates"
        private const val PLAY_STORE = "com.android.vending"
        private const val PREFS = "app_update"
        private const val KEY_UPDATING = "updating"

        private const val KEY_ALONE_VERSION = "alone_version"
        private const val KEY_ALONE_TRIES = "alone_tries"

        /** Play Protect turns away a build it has never seen, and lets it through the next time. More than that needs a person. */
        private const val MAX_TRIES_ALONE = 2

        /** Android 12 is the first to let an app replace itself unasked. */
        internal fun mayReplaceItself(
            sdk: Int,
            allowed: Boolean,
            open: Boolean,
            awayMs: Long?,
            reporting: Boolean,
            screenOn: Boolean,
        ): Boolean = sdk >= Build.VERSION_CODES.S && allowed && !open && !reporting && !screenOn &&
            (awayMs == null || awayMs >= AWAY_MS)

        private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

        /** Remember that the person asked for this update, so the next start can say it is done. */
        private fun markUpdating(context: Context) {
            prefs(context).edit().putBoolean(KEY_UPDATING, true).apply()
        }

        /** True once after an update the person asked for; false for any other install. */
        fun consumeUpdated(context: Context): Boolean {
            if (!prefs(context).getBoolean(KEY_UPDATING, false)) return false
            prefs(context).edit().remove(KEY_UPDATING).apply()
            return true
        }

        private fun installerName(context: Context): String? = runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                context.packageManager.getInstallSourceInfo(context.packageName).installingPackageName
            } else {
                @Suppress("DEPRECATION")
                context.packageManager.getInstallerPackageName(context.packageName)
            }
        }.getOrNull()
    }
}
