package com.saarthi.driver.video

import com.saarthi.core.util.DebugLog
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.net.URI
import java.util.concurrent.TimeUnit

/**
 * WHIP (RFC 9725): publishing a stream is one HTTP POST and, later, one DELETE.
 *
 *     POST {ingestUrl}   Content-Type: application/sdp   body = offer
 *       -> 201 Created   Location: {resource}            body = answer
 *     DELETE {resource}
 *
 * The bearer token is Saarthi's publish ticket. The gateway does not judge it;
 * it asks Saarthi, which owns the decision about who may point a camera at a
 * driver. The same client as the Saarthi Device app's, so the two publish to the
 * gateway identically.
 */
internal class WhipClient {

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    private val sdpMedia = "application/sdp".toMediaType()

    /**
     * The gateway said no, or could not be reached. [message] is fit for the
     * owner's command log; [retry] is false when trying again cannot help.
     */
    class Refusal(
        val status: Int,
        override val message: String,
        val retry: Boolean = true,
    ) : Exception(message)

    data class Session(
        /** Where to DELETE when the stream ends. Absolute. */
        val resourceUrl: String,
        val answerSdp: String,
    )

    /** Send a complete (non-trickle) offer and get the gateway's answer back. */
    suspend fun publish(endpoint: String, token: String, offerSdp: String): Session =
        withContext(Dispatchers.IO) {
            val request = try {
                Request.Builder()
                    .url(endpoint)
                    .header("Authorization", "Bearer $token")
                    .post(offerSdp.toRequestBody(sdpMedia))
                    .build()
            } catch (malformed: IllegalArgumentException) {
                throw Refusal(0, "Saarthi gave a video gateway address that is not a URL.", retry = false)
            }

            try {
                client.newCall(request).execute().use { response ->
                    val body = response.body?.string().orEmpty()
                    if (!response.isSuccessful) {
                        throw Refusal(response.code, refusalMessage(response.code), retry = response.code !in REFUSED)
                    }
                    if (!body.startsWith("v=")) {
                        throw Refusal(response.code, "The video gateway did not answer with a stream description.")
                    }
                    Session(resolveResource(endpoint, response.header("Location")), body)
                }
            } catch (unreachable: IOException) {
                throw Refusal(0, "The phone could not reach the video gateway.")
            }
        }

    /**
     * End a session. Best-effort: a phone that loses signal never gets to call
     * this, which is why the gateway and Saarthi both time sessions out.
     */
    suspend fun delete(resourceUrl: String, token: String) = withContext(Dispatchers.IO) {
        runCatching {
            client.newCall(
                Request.Builder()
                    .url(resourceUrl)
                    .header("Authorization", "Bearer $token")
                    .delete()
                    .build(),
            ).execute().close()
        }.onFailure { DebugLog.debug(TAG, "WHIP DELETE failed: ${it.message}") }
        Unit
    }

    companion object {
        private const val TAG = "LiveCamera"

        /** The gateway, on Saarthi's word, refused the ticket. A new attempt gets a new ticket, and the same answer. */
        private val REFUSED = setOf(401, 403)

        internal fun refusalMessage(status: Int): String = when (status) {
            401, 403 -> "Saarthi refused this phone's stream ticket at the video gateway."
            404 -> "The video gateway has no ingest endpoint at that address."
            else -> "The video gateway returned $status."
        }

        /**
         * Where the session lives. `Location` may be relative (MediaMTX sends a
         * path) or absolute; a server that omits it is closed at the endpoint.
         */
        internal fun resolveResource(endpoint: String, location: String?): String {
            if (location.isNullOrBlank()) return endpoint
            return runCatching { URI(endpoint).resolve(location).toString() }.getOrDefault(location)
        }
    }
}
