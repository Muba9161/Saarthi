package com.saarthi.driver.data

import android.content.Intent
import com.saarthi.core.util.DebugLog
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL

/**
 * Turns whatever another app sent into a destination.
 *
 * Three shapes reach this, and a driver should not have to know which they
 * were given: a `geo:` URI, a Maps link, or a forwarded message with a link
 * or a coordinate pair somewhere inside it.
 *
 * Google's own share sheet produces a short link by default, and those carry
 * no coordinates at all until they have been followed, so that one case needs
 * the network, and it is the reason any of this suspends.
 */
object SharedDestinationReader {

    /** The place [intent] names, or null when it names none. */
    suspend fun read(intent: Intent?): SharedDestination? {
        val raw = when (intent?.action) {
            Intent.ACTION_VIEW -> intent.dataString
            Intent.ACTION_SEND -> intent.getStringExtra(Intent.EXTRA_TEXT)
            else -> null
        } ?: return null

        SharedDestination.parse(raw)?.let { return it }

        val link = SharedDestination.firstUrl(raw) ?: raw
        if (!SharedDestination.isShortLink(link)) {
            DebugLog.debug(TAG, "Nothing routable in the shared text")
            return null
        }
        val destination = SharedDestination.parse(withContext(Dispatchers.IO) { follow(link) })
        if (destination == null) DebugLog.warn(TAG, "Could not resolve a shared short link")
        return destination
    }

    /**
     * Follow a short link far enough to read the coordinates out of it.
     *
     * Redirects are not followed automatically: the `Location` header is the
     * whole point, and the long URL it names is often enough on its own, so
     * chasing it by hand avoids downloading a Maps page to throw away. A short
     * chain is allowed because Google sometimes uses more than one hop.
     *
     * Deliberately quiet on failure. A driver who shared a link into Vahak and
     * got nothing will try the other app; a driver shown a crash will not use
     * this one again.
     */
    private fun follow(url: String): String? {
        var current = url
        repeat(MAX_REDIRECTS) {
            val connection = runCatching {
                (URL(current).openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = false
                    connectTimeout = LINK_TIMEOUT_MS
                    readTimeout = LINK_TIMEOUT_MS
                    requestMethod = "GET"
                    // Some shorteners answer a bare client with an interstitial
                    // rather than a redirect.
                    setRequestProperty("User-Agent", "Mozilla/5.0 (Android) Saarthi")
                }
            }.getOrNull() ?: return null

            val next = try {
                val code = connection.responseCode
                if (code in 300..399) connection.getHeaderField("Location") else null
            } catch (error: Exception) {
                DebugLog.debug(TAG, "Short link would not resolve: ${error.javaClass.simpleName}")
                null
            } finally {
                connection.disconnect()
            }

            if (next == null) return current
            current = next
            // The expanded URL is usually enough; stop as soon as it parses.
            if (SharedDestination.parse(current) != null) return current
        }
        return current
    }

    /** Enough hops for Google's chain, few enough to fail fast on a loop. */
    private const val MAX_REDIRECTS = 5

    private const val LINK_TIMEOUT_MS = 8_000

    private const val TAG = "share"
}
