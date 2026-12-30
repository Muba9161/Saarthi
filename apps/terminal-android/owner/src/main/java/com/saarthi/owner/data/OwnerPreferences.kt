package com.saarthi.owner.data

import android.content.Context

/**
 * What the owner's side remembers on this phone. Nothing here is a secret, so
 * nothing here is encrypted. Choices that belong to the phone whoever is signed
 * in (appearance, App lock, language) are in `PhonePreferences`.
 */
class OwnerPreferences(context: Context) {

    private val preferences = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    /** Whether the notification permission has been asked for on this phone; asked once, never nagged. */
    var notificationsAsked: Boolean
        get() = preferences.getBoolean(KEY_NOTIFICATIONS_ASKED, false)
        set(value) = preferences.edit().putBoolean(KEY_NOTIFICATIONS_ASKED, value).apply()

    /** The last festive calendar fetched, as JSON, with the language it was asked in and the local day it was fetched. */
    class FestiveCache(val json: String, val locale: String, val fetchedOn: String)

    var festiveCache: FestiveCache?
        get() {
            val json = preferences.getString(KEY_FESTIVE_CACHE, null) ?: return null
            return FestiveCache(
                json = json,
                locale = preferences.getString(KEY_FESTIVE_LOCALE, null).orEmpty(),
                fetchedOn = preferences.getString(KEY_FESTIVE_FETCHED_ON, null).orEmpty(),
            )
        }
        set(value) {
            preferences.edit().apply {
                if (value == null) {
                    remove(KEY_FESTIVE_CACHE)
                    remove(KEY_FESTIVE_LOCALE)
                    remove(KEY_FESTIVE_FETCHED_ON)
                } else {
                    putString(KEY_FESTIVE_CACHE, value.json)
                    putString(KEY_FESTIVE_LOCALE, value.locale)
                    putString(KEY_FESTIVE_FETCHED_ON, value.fetchedOn)
                }
            }.apply()
        }

    /** The local day (YYYY-MM-DD) the festival greeting was hidden on; it shows again the next day. */
    var festiveGreetingHiddenOn: String?
        get() = preferences.getString(KEY_FESTIVE_GREETING_HIDDEN_ON, null)
        set(value) = preferences.edit().putString(KEY_FESTIVE_GREETING_HIDDEN_ON, value).apply()

    private companion object {
        const val FILE = "saarthi-owner-preferences"
        const val KEY_NOTIFICATIONS_ASKED = "notifications_asked"
        const val KEY_FESTIVE_CACHE = "festive_calendar"
        const val KEY_FESTIVE_LOCALE = "festive_calendar_locale"
        const val KEY_FESTIVE_FETCHED_ON = "festive_calendar_fetched_on"
        const val KEY_FESTIVE_GREETING_HIDDEN_ON = "festive_greeting_hidden_on"
    }
}
