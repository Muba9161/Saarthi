package com.saarthi.driver.ui.news

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.text.format.DateUtils
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.saarthi.driver.R
import com.saarthi.driver.SaarthiDriverApp
import com.saarthi.driver.network.DriverApi
import com.saarthi.driver.network.NewsApi
import com.saarthi.driver.ui.common.currentLanguageTag
import com.saarthi.driver.ui.design.ChoiceChip
import com.saarthi.driver.ui.design.IconWell
import com.saarthi.driver.ui.design.LineIcon
import com.saarthi.driver.ui.design.LinkButton
import com.saarthi.driver.ui.design.Lucide
import com.saarthi.driver.ui.design.SType
import com.saarthi.driver.ui.design.Saarthi
import com.saarthi.driver.ui.design.Skeleton
import com.saarthi.driver.ui.design.bottomRule
import com.saarthi.driver.ui.design.card
import com.saarthi.driver.ui.design.pressable
import java.time.Instant
import java.util.Locale

/** At the top of Home: three, so the rest of Home still starts on the first screen. */
private const val SHOWN = 3

private val LANGUAGES = listOf("en", "hi")

/** What the card has to show. */
private sealed interface Headlines {
    data object Loading : Headlines
    data class Ready(val feed: NewsApi.Feed) : Headlines
    data object Failed : Headlines

    /** Nobody signed in to ask for: the card steps aside rather than asking for a sign-in on Home. */
    data object Hidden : Headlines
}

/**
 * The latest headlines for the person signed in, at the foot of Home.
 *
 * The server decides which from the account, as it does on the web; this only
 * picks English or Hindi and remembers the choice on the phone. Asked once when
 * Home appears, not on a timer, so it spends none of a driver's data in the
 * background. Each headline opens the article on the publisher's site.
 */
@Composable
fun HeadlinesCard(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val app = context.applicationContext as SaarthiDriverApp
    val news = remember(app) { NewsApi(app.driverApi) }
    val c = Saarthi.colors
    var language by remember {
        mutableStateOf(app.preferences.headlinesLanguage ?: defaultLanguage(context))
    }
    var attempt by remember { mutableIntStateOf(0) }
    var shown by remember { mutableStateOf<Headlines>(Headlines.Loading) }

    LaunchedEffect(language, attempt) {
        shown = Headlines.Loading
        shown = try {
            Headlines.Ready(news.headlines(language, SHOWN))
        } catch (_: DriverApi.Failure.SignedOut) {
            Headlines.Hidden
        } catch (_: Exception) {
            Headlines.Failed
        }
    }

    if (shown == Headlines.Hidden) return
    Column(
        modifier
            .fillMaxWidth()
            .card(radius = 22.dp)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            IconWell(Lucide.newspaper, well = c.primarySoft, ink = c.primary, size = 40.dp, radius = 12.dp, iconSize = 18.dp)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(stringResource(R.string.news_title), style = SType.bodyStrong, color = c.fg)
                Text(
                    audienceLabel((shown as? Headlines.Ready)?.feed?.audience),
                    style = SType.caption,
                    color = c.muted,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }

        val languageLabel = stringResource(R.string.news_language)
        Row(
            Modifier.semantics { contentDescription = languageLabel },
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            LANGUAGES.forEach { tag ->
                ChoiceChip(
                    stringResource(if (tag == "hi") R.string.news_lang_hi else R.string.news_lang_en),
                    selected = language == tag,
                    onClick = {
                        if (language != tag) {
                            language = tag
                            app.preferences.headlinesLanguage = tag
                        }
                    },
                    offColor = c.sunken,
                    height = 36.dp,
                )
            }
        }

        when (val now = shown) {
            Headlines.Loading -> HeadlineSkeletons()
            Headlines.Failed -> Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(stringResource(R.string.news_failed), style = SType.small, color = c.muted)
                LinkButton(stringResource(R.string.action_try_again), onClick = { attempt++ }, style = SType.smallStrong)
            }
            is Headlines.Ready -> {
                val items = now.feed.items
                if (items.isEmpty()) {
                    Text(stringResource(R.string.news_empty), style = SType.small, color = c.muted)
                } else {
                    val at = remember(now) { System.currentTimeMillis() }
                    Column {
                        items.forEachIndexed { index, headline ->
                            HeadlineRow(headline, at, divider = index < items.lastIndex) { openArticle(context, headline.url) }
                        }
                    }
                }
            }
            Headlines.Hidden -> Unit
        }
    }
}

/** One headline: the title, then the publisher and how long ago, and the sign that it leaves the app. */
@Composable
private fun HeadlineRow(headline: NewsApi.Headline, now: Long, divider: Boolean, onOpen: () -> Unit) {
    val c = Saarthi.colors
    val opens = stringResource(R.string.news_opens)
    val meta = remember(headline, now) {
        val ago = headline.publishedAt
            ?.let { runCatching { Instant.parse(it).toEpochMilli() }.getOrNull() }
            ?.let { DateUtils.getRelativeTimeSpanString(it, now, DateUtils.MINUTE_IN_MILLIS).toString() }
        listOfNotNull(headline.sourceName, ago).joinToString(" · ")
    }
    Row(
        Modifier
            .fillMaxWidth()
            .bottomRule(c.border, show = divider)
            .pressable(scale = 0.99f, label = "${headline.title}, $opens", onClick = onOpen)
            .padding(vertical = 12.dp),
        verticalAlignment = Alignment.Top,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(headline.title, style = SType.smallStrong, color = c.fg, maxLines = 3, overflow = TextOverflow.Ellipsis)
            Text(meta, style = SType.caption, color = c.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        LineIcon(Lucide.externalLink, Modifier.padding(top = 2.dp), size = 14.dp, color = c.subtle)
    }
}

/** Grey lines where headlines will be. */
@Composable
private fun HeadlineSkeletons() {
    val c = Saarthi.colors
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        repeat(3) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Skeleton(Modifier.fillMaxWidth().height(14.dp), color = c.sunken, shine = c.shine)
                Skeleton(Modifier.fillMaxWidth(0.6f).height(14.dp), color = c.sunken, shine = c.shine)
                Skeleton(Modifier.fillMaxWidth(0.35f).height(10.dp), color = c.sunken, shine = c.shine)
            }
        }
    }
}

/** Whom the server chose the headlines for; the publishers' line until it has said. */
@Composable
private fun audienceLabel(audience: String?): String = stringResource(
    when (audience) {
        "DRIVER" -> R.string.news_for_driver
        "FLEET" -> R.string.news_for_fleet
        "TRAVEL" -> R.string.news_for_travel
        "SHIPPER" -> R.string.news_for_shipper
        "SUPPLIER" -> R.string.news_for_supplier
        "ASSOCIATION" -> R.string.news_for_association
        "PERSONAL" -> R.string.news_for_personal
        else -> R.string.news_from_publishers
    },
)

/** Hindi for an app speaking Hindi, chosen or followed from the phone; English otherwise. */
private fun defaultLanguage(context: Context): String {
    val spoken = currentLanguageTag(context).ifEmpty { Locale.getDefault().language }
    return if (spoken.startsWith("hi")) "hi" else "en"
}

/** The article in the phone's browser. Only web links, though the server already sends nothing else. */
private fun openArticle(context: Context, url: String) {
    val uri = Uri.parse(url)
    if (uri.scheme != "https" && uri.scheme != "http") return
    try {
        context.startActivity(Intent(Intent.ACTION_VIEW, uri))
    } catch (_: ActivityNotFoundException) {
    }
}
