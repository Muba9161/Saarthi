package com.saarthi.driver.data

import android.content.Context
import com.saarthi.core.data.TerminalSettings
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Choices that belong to the driver app and to nobody else.
 *
 * Kept apart from [TerminalSettings], which the fitted tablet shares: a tablet
 * has no "follow the phone" appearance and no instruments to hide, and a
 * setting added there would be one the tablet had to carry and ignore.
 *
 * Every value is observable, because each is changed on one screen (Profile)
 * and read on another (the theme, the Map tab, the assistant) while both are
 * on show.
 */
class DriverPreferences(context: Context, settings: TerminalSettings) {

    private val preferences =
        context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    /** How the app is painted, the live map included. */
    enum class Appearance { PHONE, LIGHT, DARK }

    private val _appearance = MutableStateFlow(
        preferences.getString(KEY_APPEARANCE, null)
            ?.let { saved -> runCatching { Appearance.valueOf(saved) }.getOrNull() }
            // The first launch after this setting existed: carry over the old
            // dark switch rather than repainting somebody's app on them.
            ?: if (settings.darkTheme) Appearance.DARK else Appearance.PHONE,
    )
    val appearance: StateFlow<Appearance> = _appearance.asStateFlow()

    fun setAppearance(value: Appearance) {
        preferences.edit().putString(KEY_APPEARANCE, value.name).apply()
        _appearance.value = value
    }

    /**
     * Whether the Map tab shows speed, engine, fuel and coolant.
     *
     * On by default. Turning it off hides the readings from the driver's view
     * only — the phone keeps reporting them to the fleet either way.
     */
    private val _instruments = MutableStateFlow(preferences.getBoolean(KEY_INSTRUMENTS, true))
    val instruments: StateFlow<Boolean> = _instruments.asStateFlow()

    fun setInstruments(shown: Boolean) {
        preferences.edit().putBoolean(KEY_INSTRUMENTS, shown).apply()
        _instruments.value = shown
    }

    /**
     * Whether "Hey Saarthi" is listened for while the app is open on a shift.
     *
     * On by default on a driver's own phone, which is in their hand or on
     * their dash rather than fitted in somebody else's cab; the fitted tablet
     * keeps its own setting, off. The phone shows its microphone dot while the
     * phrase is listened for, and the switch in Profile turns it off.
     */
    private val _wakeWord = MutableStateFlow(preferences.getBoolean(KEY_WAKE_WORD, true))
    val wakeWord: StateFlow<Boolean> = _wakeWord.asStateFlow()

    fun setWakeWord(on: Boolean) {
        preferences.edit().putBoolean(KEY_WAKE_WORD, on).apply()
        _wakeWord.value = on
    }

    /**
     * Ask for a fingerprint, face or the phone's screen lock before the app opens.
     *
     * Off by default, as in the owner app: the session restores silently and
     * the app opens straight away unless the driver turns this on in Profile.
     * It guards the screen only. The session itself is in encrypted storage
     * either way, and Android does the checking, so Humsafar never sees a
     * fingerprint or the phone's PIN.
     */
    private val _appLock = MutableStateFlow(preferences.getBoolean(KEY_APP_LOCK, false))
    val appLock: StateFlow<Boolean> = _appLock.asStateFlow()

    fun setAppLock(on: Boolean) {
        preferences.edit().putBoolean(KEY_APP_LOCK, on).apply()
        _appLock.value = on
    }

    /**
     * "Festive looks" as this phone remembers it: garland, greeting and colours
     * on festival days.
     *
     * On by default. While somebody is signed in their account's choice wins
     * (see `FestiveLooks`); this is the choice kept on the phone, so it stays
     * after signing out.
     */
    private val _festiveLooks = MutableStateFlow(preferences.getBoolean(KEY_FESTIVE_LOOKS, true))
    val festiveLooks: StateFlow<Boolean> = _festiveLooks.asStateFlow()

    fun setFestiveLooks(on: Boolean) {
        preferences.edit().putBoolean(KEY_FESTIVE_LOOKS, on).apply()
        _festiveLooks.value = on
    }

    /** The language headlines were last read in on Home ("en" or "hi"); null until one is picked. */
    var headlinesLanguage: String?
        get() = preferences.getString(KEY_HEADLINES_LANGUAGE, null)
        set(value) = preferences.edit().putString(KEY_HEADLINES_LANGUAGE, value).apply()

    private companion object {
        const val FILE = "saarthi_driver_preferences"
        const val KEY_FESTIVE_LOOKS = "festive_looks"
        const val KEY_APPEARANCE = "appearance"
        const val KEY_INSTRUMENTS = "instruments_on_map"
        const val KEY_WAKE_WORD = "wake_word"
        const val KEY_APP_LOCK = "app_lock"
        const val KEY_HEADLINES_LANGUAGE = "headlines_language"
    }
}
