// Variable-font weights are marked experimental in this Compose release.
@file:OptIn(ExperimentalTextApi::class)

package com.saarthi.design

import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.saarthi.design.R

/**
 * Barlow, at the four weights the design uses.
 *
 * It covers the Latin alphabet only; Android draws Hindi and the other Indian
 * scripts in the system's own Noto beside it.
 */
val Barlow = FontFamily(
    Font(R.font.barlow_regular, FontWeight.Normal),
    Font(R.font.barlow_medium, FontWeight.Medium),
    Font(R.font.barlow_semibold, FontWeight.SemiBold),
    Font(R.font.barlow_bold, FontWeight.Bold),
)

/** Trip references and MAC addresses. */
val PlateMono = FontFamily(
    Font(R.font.roboto_mono_semibold, FontWeight.Medium),
    Font(R.font.roboto_mono_semibold, FontWeight.SemiBold),
    Font(R.font.roboto_mono_bold, FontWeight.Bold),
)

/** Hindi names in the language list, so they are never drawn in a fallback. */
val Devanagari = FontFamily(
    Font(
        R.font.noto_sans_devanagari_variable,
        weight = FontWeight.Medium,
        variationSettings = FontVariation.Settings(FontVariation.weight(500)),
    ),
    Font(
        R.font.noto_sans_devanagari_variable,
        weight = FontWeight.SemiBold,
        variationSettings = FontVariation.Settings(FontVariation.weight(600)),
    ),
)

/** Line heights exactly as specified, with no extra padding above the first line. */
private val Tight = LineHeightStyle(
    alignment = LineHeightStyle.Alignment.Center,
    trim = LineHeightStyle.Trim.Both,
)

private fun barlow(
    size: TextUnit,
    weight: FontWeight = FontWeight.Medium,
    lineHeight: TextUnit = TextUnit.Unspecified,
    tracking: TextUnit = TextUnit.Unspecified,
) = TextStyle(
    fontFamily = Barlow,
    fontSize = size,
    fontWeight = weight,
    lineHeight = lineHeight,
    letterSpacing = tracking,
    lineHeightStyle = Tight,
)

/**
 * The type scale of the Night design.
 *
 * Letter spacing is carried in `em`, as the design writes it, so a heading keeps
 * its tightness at whatever size it is drawn.
 */
object SType {
    /** The one big heading on a step. */
    val display = barlow(32.sp, FontWeight.SemiBold, 37.sp, (-0.015).em)

    /** The welcome screen's headline. */
    val hero = barlow(36.sp, FontWeight.Bold, 44.sp, (-0.01).em)

    /** Celebration titles: approved, saved, all set. */
    val celebrate = barlow(32.sp, FontWeight.SemiBold, 37.sp, (-0.015).em)

    /** A check card's question, a big plate-less title. */
    val title = barlow(27.sp, FontWeight.SemiBold, 32.sp, (-0.015).em)

    /** Sheet and panel titles. */
    val sheetTitle = barlow(26.sp, FontWeight.SemiBold, 31.sp, (-0.015).em)

    /** Section headings inside a scrolling tab. */
    val section = barlow(20.sp, FontWeight.SemiBold, 25.sp, (-0.005).em)

    /** A home's own title: "Hi, Ravi", "Your trips". */
    val homeTitle = barlow(26.sp, FontWeight.SemiBold, 30.sp, (-0.01).em)

    /** The title in the middle of an opened screen's bar, and a figure of the same weight. */
    val headerTitle = barlow(21.sp, FontWeight.SemiBold, 26.sp, (-0.01).em)

    /** The quiet line above a title. */
    val eyebrow = barlow(15.sp, FontWeight.Medium, 19.sp)

    /** The sentence under a heading. */
    val lead = barlow(17.sp, FontWeight.Medium, 25.sp)

    val body = barlow(16.sp, FontWeight.Medium, 23.sp)
    val bodyMedium = barlow(16.sp, FontWeight.Medium, 23.sp)
    val bodyStrong = barlow(17.sp, FontWeight.SemiBold, 23.sp)
    val rowTitle = barlow(17.sp, FontWeight.SemiBold, 22.sp)
    val cardTitle = barlow(18.sp, FontWeight.SemiBold, 23.sp)
    val small = barlow(15.sp, FontWeight.Medium, 20.sp)
    val smallStrong = barlow(15.sp, FontWeight.SemiBold, 20.sp)
    val caption = barlow(14.sp, FontWeight.Medium, 18.sp)
    val captionStrong = barlow(14.sp, FontWeight.SemiBold, 18.sp)
    val micro = barlow(13.sp, FontWeight.Medium, 16.sp)
    val microStrong = barlow(13.sp, FontWeight.SemiBold, 16.sp)

    /** The label inside the top of a field. */
    val fieldLabel = barlow(14.sp, FontWeight.Medium, 17.sp)

    /** What goes in a field. */
    val field = barlow(18.sp, FontWeight.Medium, 23.sp)

    val button = barlow(19.sp, FontWeight.SemiBold, 23.sp)
    val buttonSmall = barlow(16.sp, FontWeight.SemiBold, 20.sp)
    val chip = barlow(15.sp, FontWeight.SemiBold, 19.sp)

    /** A reading on an instrument card. */
    val metric = barlow(25.sp, FontWeight.SemiBold, 29.sp, (-0.015).em)

    /** The big figure on a hero card. */
    val figure = barlow(36.sp, FontWeight.SemiBold, 40.sp, (-0.015).em)

    /** A plate, at whatever size the caller asks for. */
    fun plate(size: TextUnit, tracking: TextUnit = 0.06.em) = TextStyle(
        fontFamily = Barlow,
        fontWeight = FontWeight.Bold,
        fontSize = size,
        letterSpacing = tracking,
        lineHeightStyle = Tight,
    )

    /** A reference or code in monospace, lighter than a plate. */
    fun mono(size: TextUnit, weight: FontWeight = FontWeight.SemiBold, tracking: TextUnit = 0.02.em) =
        TextStyle(
            fontFamily = PlateMono,
            fontWeight = weight,
            fontSize = size,
            letterSpacing = tracking,
            lineHeightStyle = Tight,
        )
}
