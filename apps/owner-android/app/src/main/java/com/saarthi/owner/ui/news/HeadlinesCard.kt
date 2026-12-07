package com.saarthi.owner.ui.news

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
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
import com.saarthi.owner.OwnerApp
import com.saarthi.owner.R
import com.saarthi.owner.network.NewsApi
import com.saarthi.owner.ui.common.Language
import com.saarthi.owner.ui.common.Loadable
import com.saarthi.owner.ui.common.ago
import com.saarthi.owner.ui.common.isNow
import com.saarthi.owner.ui.common.readable
import com.saarthi.owner.ui.design.ChoiceChip
import com.saarthi.owner.ui.design.IconWell
import com.saarthi.owner.ui.design.LineIcon
import com.saarthi.owner.ui.design.LinkButton
import com.saarthi.owner.ui.design.Lucide
import com.saarthi.owner.ui.design.SType
import com.saarthi.owner.ui.design.Saarthi
import com.saarthi.owner.ui.design.Skeleton
import com.saarthi.owner.ui.design.bottomRule
import com.saarthi.owner.ui.design.card
import com.saarthi.owner.ui.design.pressable

/** At the top of Home: three, so the rest of Home still starts on the first screen. */
private const val SHOWN = 3

private val LANGUAGES = listOf("en", "hi")

/**
 * The latest industry headlines for this account, at the foot of Home.
 *
 * The server decides which headlines from the account, as it does on the web;
 * this only picks English or Hindi and remembers the choice on the phone. Each
 * headline opens the article on the publisher's site, because the article is
 * theirs: Saarthi shows the headline and where it is from.
 */
@Composable
fun HeadlinesCard(app: OwnerApp, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val c = Saarthi.colors
    var language by remember {
        mutableStateOf(app.preferences.headlinesLanguage ?: if (Language.spoken(context).startsWith("hi")) "hi" else "en")
    }
    var attempt by remember { mutableIntStateOf(0) }
    var feed by remember { mutableStateOf<Loadable<NewsApi.Feed>>(Loadable.Loading) }

    LaunchedEffect(language, attempt) {
        feed = Loadable.Loading
        feed = try {
            Loadable.Ready(app.news.headlines(language, SHOWN))
        } catch (failure: Exception) {
            Loadable.Failed(failure.readable())
        }
    }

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
                    audienceLabel((feed as? Loadable.Ready)?.value?.audience),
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

        when (val shown = feed) {
            Loadable.Loading -> HeadlineSkeletons()
            is Loadable.Failed -> Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(stringResource(R.string.news_failed), style = SType.small, color = c.muted)
                LinkButton(stringResource(R.string.ui_try_again), onClick = { attempt++ }, style = SType.smallStrong)
            }
            is Loadable.Ready -> {
                val items = shown.value.items
                if (items.isEmpty()) {
                    Text(stringResource(R.string.news_empty), style = SType.small, color = c.muted)
                } else {
                    Column {
                        items.forEachIndexed { index, headline ->
                            HeadlineRow(headline, divider = index < items.lastIndex) { openArticle(context, headline.url) }
                        }
                    }
                }
            }
        }
    }
}

/** One headline: the title, then the publisher and how long ago, and the sign that it leaves the app. */
@Composable
private fun HeadlineRow(headline: NewsApi.Headline, divider: Boolean, onOpen: () -> Unit) {
    val c = Saarthi.colors
    val opens = stringResource(R.string.news_opens)
    val meta = buildString {
        append(headline.sourceName)
        headline.publishedAt?.let { at ->
            append(" · ")
            append(if (isNow(at)) ago(at) else stringResource(R.string.news_ago, ago(at)))
        }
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

/** The article in the phone's browser. Only web links, though the server already sends nothing else. */
private fun openArticle(context: Context, url: String) {
    val uri = Uri.parse(url)
    if (uri.scheme != "https" && uri.scheme != "http") return
    try {
        context.startActivity(Intent(Intent.ACTION_VIEW, uri))
    } catch (_: ActivityNotFoundException) {
    }
}
