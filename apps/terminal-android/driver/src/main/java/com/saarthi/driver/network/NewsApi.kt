package com.saarthi.driver.network

import kotlinx.serialization.Serializable

/**
 * The latest industry headlines for the signed-in person.
 *
 * Asked with the person's own sign-in through [DriverApi], never the terminal
 * pairing: the server picks the headlines from the account (a driver reads the
 * drivers' set, an owner signed in here the fleet's), as it does for the web.
 */
class NewsApi(private val api: DriverApi) {

    /** `NewsHeadlineView`: a headline and where it is from. The article stays on the publisher's site. */
    @Serializable
    data class Headline(
        val id: String,
        val title: String,
        val url: String,
        val sourceName: String,
        val publishedAt: String? = null,
    )

    /** `NewsFeedView`: whom the headlines were chosen for, and the headlines. */
    @Serializable
    data class Feed(val audience: String = "", val language: String = "en", val items: List<Headline> = emptyList())

    /** `GET /news/headlines`: [language] is `en` or `hi`. */
    suspend fun headlines(language: String, limit: Int): Feed =
        api.get("/api/v1/news/headlines?lang=$language&limit=$limit", Feed.serializer()) ?: Feed()
}
