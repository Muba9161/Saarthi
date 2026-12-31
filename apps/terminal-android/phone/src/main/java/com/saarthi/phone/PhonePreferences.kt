package com.saarthi.phone

import android.annotation.SuppressLint
import android.content.Context
import com.saarthi.design.Appearance
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * This phone's own choices, the same whoever is signed in. Nothing here is a
 * secret, so nothing here is encrypted.
 *
 * Every value is observable, because each is changed on one screen and read on
 * another while both are on show. One instance for the process, so the theme,
 * the lock and both sides of the app always agree.
 *
 * Kept in the file the driver app always used: a driver updating to Vahak keeps
 * the look, the lock and the festive choice they already made.
 */
class PhonePreferences private constructor(context: Context) {

    private val preferences = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    private val _appearance = MutableStateFlow(
        preferences.getString(KEY_APPEARANCE, null)
            ?.let { saved -> runCatching { Appearance.valueOf(saved) }.getOrNull() }
            // Night is Vahak's own look, so it is the one a new phone opens in.
            ?: Appearance.DARK,
    )

    /** How the app is painted, the live map included. */
    val appearance: StateFlow<Appearance> = _appearance.asStateFlow()

    fun setAppearance(value: Appearance) {
        preferences.edit().putString(KEY_APPEARANCE, value.name).apply()
        _appearance.value = value
    }

    private val _appLock = MutableStateFlow(preferences.getBoolean(KEY_APP_LOCK, false))

    /**
     * Ask for a fingerprint, face or the phone's screen lock before the app opens.
     *
     * Off until somebody turns it on. It guards the screen only: the session is
     * in encrypted storage either way, and Android does the checking, so Vahak
     * never sees a fingerprint or the phone's PIN.
     */
    val appLock: StateFlow<Boolean> = _appLock.asStateFlow()

    fun setAppLock(on: Boolean) {
        preferences.edit().putBoolean(KEY_APP_LOCK, on).apply()
        _appLock.value = on
    }

    private val _festiveLooks = MutableStateFlow(preferences.getBoolean(KEY_FESTIVE_LOOKS, true))

    /**
     * Festive looks on this phone: what the screens before sign-in follow. It
     * mirrors the signed-in account's own choice, so somebody who turned it off
     * is not greeted by a garland on the sign-in screen either.
     */
    val festiveLooks: StateFlow<Boolean> = _festiveLooks.asStateFlow()

    fun setFestiveLooks(on: Boolean) {
        if (_festiveLooks.value == on) return
        preferences.edit().putBoolean(KEY_FESTIVE_LOOKS, on).apply()
        _festiveLooks.value = on
    }

    /** The language headlines were last read in on Home ("en" or "hi"); null until one is picked. */
    var headlinesLanguage: String?
        get() = preferences.getString(KEY_HEADLINES_LANGUAGE, null)
        set(value) = preferences.edit().putString(KEY_HEADLINES_LANGUAGE, value).apply()

    companion object {
        private const val FILE = "saarthi_driver_preferences"
        private const val KEY_APPEARANCE = "appearance"
        private const val KEY_APP_LOCK = "app_lock"
        private const val KEY_FESTIVE_LOOKS = "festive_looks"
        private const val KEY_HEADLINES_LANGUAGE = "headlines_language"

        // Holds the application's context only, which lives exactly as long as the process.
        @SuppressLint("StaticFieldLeak")
        @Volatile
        private var instance: PhonePreferences? = null

        fun from(context: Context): PhonePreferences =
            instance ?: synchronized(this) {
                instance ?: PhonePreferences(context.applicationContext).also { instance = it }
            }
    }
}
