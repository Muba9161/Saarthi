package com.saarthi.driver.ui.auth

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.saarthi.design.AlwaysDark
import com.saarthi.design.BrandMark
import com.saarthi.design.Garland
import com.saarthi.design.LineIcon
import com.saarthi.design.Lucide
import com.saarthi.design.R as DesignR
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.SaarthiButton
import com.saarthi.design.SystemBars
import com.saarthi.design.page
import com.saarthi.design.pressable
import com.saarthi.design.rise
import com.saarthi.design.stagger
import com.saarthi.driver.R
import com.saarthi.phone.Language
import com.saarthi.phone.R as PhoneR

/**
 * The first screen anybody sees: a vehicle coming out of the night, what the
 * app is in two short lines, and one way on. It is always dark, because the
 * picture is.
 */
@Composable
fun WelcomeScreen(
    onStart: () -> Unit,
    onLanguage: () -> Unit,
    garland: Garland? = null,
) = AlwaysDark {
    SystemBars(lightContent = true)
    val c = Saarthi.colors
    BoxWithConstraints(Modifier.fillMaxSize().page()) {
        val tall = maxHeight
        Box(
            Modifier
                .align(Alignment.TopEnd)
                .offset(x = 90.dp, y = (-110).dp)
                .size(360.dp)
                .background(Brush.radialGradient(0f to c.primary.copy(alpha = 0.55f), 0.68f to c.primary.copy(alpha = 0f))),
        )
        // Larger than the screen and half out of it on the left, so only its face is in the picture.
        Image(
            painterResource(DesignR.drawable.vehicle_bus),
            contentDescription = null,
            contentScale = ContentScale.FillWidth,
            modifier = Modifier
                .wrapContentSize(Alignment.TopEnd, unbounded = true)
                .align(Alignment.TopEnd)
                .offset(x = (-62).dp, y = tall * 0.114f)
                .requiredWidth(tall * 0.83f),
        )
        Box(
            Modifier
                .fillMaxWidth()
                .offset(y = tall * 0.5f)
                .height(tall * 0.5f)
                .background(Brush.verticalGradient(0f to Color.Transparent, 0.24f to c.canvas, 1f to c.pageEnd)),
        )

        garland?.draw?.invoke(this)

        Row(
            Modifier
                .fillMaxWidth()
                .windowInsetsPadding(WindowInsets.statusBars)
                .padding(start = 24.dp, end = 22.dp, top = 14.dp + (garland?.height ?: 0.dp)),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            BrandMark(58.dp)
            LanguageChip(onLanguage)
        }

        Column(
            Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .windowInsetsPadding(WindowInsets.navigationBars)
                .padding(start = 26.dp, end = 26.dp, bottom = 32.dp),
        ) {
            Text(stringResource(R.string.welcome_title), style = SType.hero, color = c.fg, modifier = Modifier.padding(end = 24.dp).rise(stagger(1)))
            Text(
                stringResource(R.string.welcome_body),
                style = SType.lead,
                color = c.muted,
                modifier = Modifier.padding(top = 14.dp, bottom = 40.dp).rise(stagger(2)),
            )
            SaarthiButton(stringResource(R.string.welcome_start), onStart, Modifier.rise(stagger(3)))
        }
    }
}

/** The language in force, in its own script, and the way to another. */
@Composable
internal fun LanguageChip(onClick: () -> Unit, modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    Row(
        modifier
            .height(48.dp)
            .pressable(label = stringResource(PhoneR.string.language_sheet_title), onClick = onClick),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        LineIcon(Lucide.languages, size = 20.dp, color = c.fg, stroke = 1.8f)
        // Both scripts until somebody has picked one, so either reader finds it.
        Text(Language.current(LocalContext.current)?.nativeName ?: "English · हिन्दी", style = SType.body, color = c.fg)
    }
}
