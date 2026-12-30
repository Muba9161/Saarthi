package com.saarthi.driver.network

import kotlinx.serialization.KSerializer

/**
 * Signed-in calls, whoever is signed in and wherever their session is kept.
 *
 * A driver's session belongs to [DriverApi]. Riding along is also for Personal
 * account holders, whose session is kept on the owner's side of Vahak, so what
 * it asks Saarthi goes through this rather than through one side's client.
 *
 * Every refusal is a [DriverApi.Failure], so a screen reads the same way for both.
 */
interface AccountCalls {
    /** Null when the server answered with nothing. */
    suspend fun <T> get(path: String, serializer: KSerializer<T>): T?

    suspend fun <T> post(path: String, body: String, serializer: KSerializer<T>): T
}

/** The owner's side of Vahak, as the driver's side needs it. The application joins the two. */
interface OwnerSide {
    /**
     * Take over the session [refreshToken] belongs to, for an account that is
     * not a driver's. Throws [DriverApi.Failure] when it could not.
     */
    suspend fun open(refreshToken: String)

    /** Calls made as whoever is signed in there. */
    val calls: AccountCalls
}
