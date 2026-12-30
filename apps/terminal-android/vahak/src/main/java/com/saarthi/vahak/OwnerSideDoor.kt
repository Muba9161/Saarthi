package com.saarthi.vahak

import com.saarthi.driver.network.AccountCalls
import com.saarthi.driver.network.DriverApi
import com.saarthi.driver.network.OwnerSide
import com.saarthi.owner.OwnerApp
import com.saarthi.owner.R
import com.saarthi.owner.network.OwnerApi
import com.saarthi.owner.ui.common.Words
import kotlinx.serialization.KSerializer

/**
 * The owner's side, as the driver's side is allowed to use it: hand an account
 * over, and make the few calls riding along needs as whoever is signed in there.
 *
 * Each side has its own client and its own words for what went wrong, so the
 * one thing done here is to translate.
 */
class OwnerSideDoor(private val owner: () -> OwnerApp) : OwnerSide {

    override suspend fun open(refreshToken: String) {
        translated { owner().api.open(refreshToken) }
    }

    override val calls = object : AccountCalls {
        override suspend fun <T> get(path: String, serializer: KSerializer<T>): T? =
            translated { owner().api.get(path.removePrefix(API_ROOT), serializer) }

        override suspend fun <T> post(path: String, body: String, serializer: KSerializer<T>): T =
            translated { owner().api.post(path.removePrefix(API_ROOT), body, serializer) }
                ?: throw DriverApi.Failure.Refused(200, Words.get(R.string.net_error_empty_reply))
    }

    private suspend fun <T> translated(call: suspend () -> T): T =
        try {
            call()
        } catch (failure: OwnerApi.Failure) {
            throw when (failure) {
                is OwnerApi.Failure.Offline -> DriverApi.Failure.Offline(failure)
                is OwnerApi.Failure.SignedOut -> DriverApi.Failure.SignedOut
                is OwnerApi.Failure.Refused -> DriverApi.Failure.Refused(failure.status, failure.message, failure.code)
            }
        }

    private companion object {
        /** The owner's client adds it itself. */
        const val API_ROOT = "/api/v1"
    }
}
