package com.saarthi.driver.ui.shift

import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.saarthi.core.festive.FestiveBand
import com.saarthi.core.festive.FestiveBandHeight
import com.saarthi.core.festive.FestiveBandStyle
import com.saarthi.design.AccountButton
import com.saarthi.design.Avatar
import com.saarthi.design.BarAction
import com.saarthi.design.BarItem
import com.saarthi.design.BellButton
import com.saarthi.design.HomeHeader
import com.saarthi.design.Lucide
import com.saarthi.design.Saarthi
import com.saarthi.design.SaarthiTabBar
import com.saarthi.design.SosButton
import com.saarthi.design.headerClearance
import com.saarthi.driver.R
import com.saarthi.driver.ui.common.rememberSaarthiPhoto

/** The driver's places, in the order the bar shows them. The profile is reached from the driver's picture instead. */
enum class ShiftTab(@StringRes val label: Int, val icon: String, val inBar: Boolean = true) {
    HOME(R.string.tab_home, Lucide.home),
    MAP(R.string.tab_map, Lucide.map),
    TRIPS(R.string.tab_trips, Lucide.route),
    PAPERS(R.string.tab_papers, Lucide.fileText),
    PROFILE(R.string.tab_profile, Lucide.user, inBar = false),
}

/** What a scrolling tab leaves clear at its top, with room for the festival garland when the header wears one. */
@Composable
fun headerClearance(garland: Boolean): Dp = headerClearance(above = if (garland) FestiveBandHeight else 0.dp)

/** Who the header's picture shows. */
@Immutable
data class HeaderDriver(val name: String, val avatarUrl: String?)

/**
 * The header on Home, Trips, Papers and Profile: where you are, SOS, and the
 * driver's own picture. The bell joins them while something is unread; read
 * notices are kept behind Home's own tile.
 *
 * On a festival day Home passes the festival's garland as [band], drawn under
 * the status bar and above the row, and the wish's colour as [titleColor];
 * the tab underneath leaves room for it through [headerClearance].
 */
@Composable
fun ShiftHeader(
    eyebrow: String,
    title: String,
    driver: HeaderDriver,
    unread: Int,
    onBell: () -> Unit,
    onSos: () -> Unit,
    onProfile: () -> Unit,
    modifier: Modifier = Modifier,
    titleColor: Color = Saarthi.colors.fg,
    band: FestiveBandStyle? = null,
) = HomeHeader(
    eyebrow = eyebrow,
    title = title,
    modifier = modifier,
    titleColor = titleColor,
    band = band?.let { style -> { FestiveBand(style) } },
) {
    if (unread > 0) BellButton(unread, pluralStringResource(R.plurals.notices_new_label, unread, unread), onBell)
    SosButton(onSos)
    AccountButton(stringResource(R.string.header_profile), onProfile) {
        Avatar(driver.name, 48.dp, brand = true, photo = rememberSaarthiPhoto(driver.avatarUrl, 48.dp))
    }
}

/** The bar across the foot of the shift, with Saarthi's microphone standing in its middle. */
@Composable
fun ShiftTabBar(
    active: ShiftTab,
    onSelect: (ShiftTab) -> Unit,
    onAssistant: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val places = remember { ShiftTab.entries.filter { it.inBar } }
    SaarthiTabBar(
        items = places.map { BarItem(it.icon, stringResource(it.label)) },
        active = places.indexOf(active).takeIf { it >= 0 },
        onSelect = { onSelect(places[it]) },
        modifier = modifier,
        action = BarAction(Lucide.mic, stringResource(R.string.assistant_title), onAssistant),
    )
}
