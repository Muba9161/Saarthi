package com.saarthi.owner.video

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.net.URI
import java.net.UnknownServiceException
import java.util.concurrent.TimeUnit

/**
 * WHEP: WebRTC-HTTP Egress Protocol, the watching half of the WHIP the device
 * app publishes with.
 *
 *     POST {gatewayUrl}   Content-Type: application/sdp   body = offer
 *       → 201 Created     Location: {resource}            body = answer
 *     DELETE {resource}   when the viewer leaves
 *
 * The bearer token is Saarthi's viewing ticket. The gateway hands it back to
 * Saarthi to decide, so who may watch a camera is settled where the access log is.
 */
internal class WhepClient {

    private val client = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        // Bounded, because a request that never returns reads as "nearly there"
        // rather than "broken": a tunnel or captive portal can hold one open.
        .callTimeout(15, TimeUnit.SECONDS)
        .build()

    data class Session(
        /** Where to DELETE when the view ends. Absolute. */
        val resourceUrl: String,
        val answerSdp: String,
    )

    /** The gateway would not play the stream, and [reason] says why in a form a screen can word. */
    class Refusal(val reason: LiveFailure) : Exception(reason.name)

    /**
     * Send an offer with ICE gathering finished and get the answer back.
     *
     * Non-trickle on purpose: the optional PATCH for trickled candidates is not
     * implemented everywhere, and a second's wait at start works with every gateway.
     */
    suspend fun play(endpoint: String, token: String, offerSdp: String): Session = withContext(Dispatchers.IO) {
        val request = try {
            Request.Builder()
                .url(endpoint)
                .header("Authorization", "Bearer $token")
                .post(offerSdp.toRequestBody(SDP))
                .build()
        } catch (malformed: IllegalArgumentException) {
            throw Refusal(LiveFailure.FAILED)
        }

        // Reading the answer can fail as much as sending the offer, so both sit inside one catch.
        try {
            client.newCall(request).execute().use {
                if (!it.isSuccessful) throw Refusal(failureFor(it.code))
                val answer = it.body?.string().orEmpty()
                // An answer that is not SDP is something in front of the gateway replying
                // instead of it, most often a tunnel's web page.
                if (!answer.trimStart().startsWith("v=")) throw Refusal(LiveFailure.FAILED)
                Session(resolveResource(endpoint, it.header("Location")), answer)
            }
        } catch (blocked: UnknownServiceException) {
            // Android refuses cleartext to anything but the dev machine, before a byte leaves.
            throw Refusal(LiveFailure.INSECURE_GATEWAY)
        } catch (unreachable: IOException) {
            throw Refusal(LiveFailure.UNREACHABLE)
        }
    }

    /**
     * End the view at the gateway. Best-effort: a phone that loses signal never
     * gets here, which is why the gateway times sessions out on its own.
     */
    suspend fun stop(resourceUrl: String, token: String) = withContext(Dispatchers.IO) {
        runCatching {
            client.newCall(
                Request.Builder()
                    .url(resourceUrl)
                    .header("Authorization", "Bearer $token")
                    .delete()
                    .build(),
            ).execute().close()
        }
        Unit
    }

    companion object {
        private val SDP = "application/sdp".toMediaType()

        /** A refused WHEP request, as the reason a viewer is shown. */
        fun failureFor(status: Int): LiveFailure = when (status) {
            401, 403 -> LiveFailure.REFUSED
            // MediaMTX answers 404 on a path nobody is publishing to.
            404 -> LiveFailure.NOT_STREAMING
            else -> LiveFailure.FAILED
        }

        /**
         * Where the session lives. `Location` may be relative (MediaMTX sends a
         * path) or absolute; without one, the endpoint itself is the only handle left.
         */
        fun resolveResource(endpoint: String, location: String?): String {
            if (location.isNullOrBlank()) return endpoint
            return runCatching { URI(endpoint).resolve(location).toString() }.getOrDefault(location)
        }
    }
}
