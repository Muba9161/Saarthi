package com.saarthi.driver.data

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Choices only a driver has: the readings on the map, and "Hey Saarthi".
 *
 * What belongs to the phone whoever is signed in (appearance, App lock,
 * festive looks) is in `PhonePreferences`, in the same file on the phone.
 *
 * Every value is observable, because each is changed on one screen (Profile)
 * and read on another (the Map tab, the assistant) while both are on show.
 */
class DriverPreferences(context: Context) {

    private val preferences =
        context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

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

    private companion object {
        const val FILE = "saarthi_driver_preferences"
        const val KEY_INSTRUMENTS = "instruments_on_map"
        const val KEY_WAKE_WORD = "wake_word"
    }
}
