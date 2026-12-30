package com.saarthi.design

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

/**
 * Every colour Vahak draws with, in its light and dark forms.
 *
 * The dark form is the Night design token for token, so a screen built here and
 * the same screen on the design canvas agree to the hex; the light form is the
 * same orange on warm white. Screens read these through [Saarthi.colors] and
 * never hard-code a value, which is what lets the Phone / Light / Dark switch
 * repaint the whole app at once.
 *
 * The live map follows the same switch with its own colours, [MapInk].
 */
@Immutable
data class SaarthiPalette(
    val dark: Boolean,
    val canvas: Color,
    val card: Color,
    val elevated: Color,
    val sunken: Color,
    val segment: Color,
    val segmentOn: Color,
    val fg: Color,
    val muted: Color,
    val subtle: Color,
    val border: Color,
    val borderStrong: Color,
    val input: Color,
    val track: Color,
    val primary: Color,
    val onPrimary: Color,
    val primarySoft: Color,
    val primaryWash: Color,
    val primaryRing: Color,
    val glow: Color,
    val glowStrong: Color,
    val joinWash: Color,
    val success: Color,
    val successSoft: Color,
    val successBg: Color,
    val successWash: Color,
    val successGlow: Color,
    val warning: Color,
    val warningSoft: Color,
    val warningBg: Color,
    val warningWash: Color,
    val warningRing: Color,
    val warningGlow: Color,
    val danger: Color,
    val dangerSoft: Color,
    val dangerBg: Color,
    val dangerWash: Color,
    val dangerRing: Color,
    val accent: Color,
    val accentSoft: Color,
    val info: Color,
    val infoSoft: Color,
    /** The 1px outline every card carries. */
    val ring: Color,
    /** The shadow a card casts; transparent in dark, where shadows vanish. */
    val shadow: Color,
    /** The sweep across a loading skeleton. */
    val shine: Color,
    /** The drawn street map behind the waiting-for-approval screen. */
    val stage: Color,
    val street: Color,
    val artery: Color,
    /** The SOS button. */
    val sos: Color,
    /** The page falls from [pageTop] through [canvas] to [pageEnd]. */
    val pageTop: Color,
    val pageEnd: Color,
    /** A card's own fall of light, top left to bottom right. */
    val cardTop: Color,
    val cardEnd: Color,
    /** Round buttons and icon wells, which stand a little proud of the page. */
    val raisedTop: Color,
    val raisedEnd: Color,
    /** What a filled button, a chosen segment and a progress bar are painted with. */
    val action: Color,
    val actionEnd: Color,
    val onAction: Color,
    /** The ground of anything typed into. */
    val field: Color,
    /** The tab bar across the foot. */
    val barTop: Color,
    val barEnd: Color,
    val barInk: Color,
    /** A sheet that rises from the foot. */
    val sheetTop: Color,
    val sheetEnd: Color,
) {
    /**
     * Whether a colour is one of the tinted grounds an icon sits on.
     *
     * Night draws every such icon on the same raised round button and lets the
     * icon's own colour say what it means.
     */
    fun isTint(color: Color): Boolean = color in tints

    private val tints = setOf(
        primarySoft, primaryWash, successSoft, successBg, successWash, warningSoft, warningBg, warningWash,
        dangerSoft, dangerBg, dangerWash, accentSoft, infoSoft, sunken, card,
    )
}

val LightPalette = SaarthiPalette(
    dark = false,
    canvas = Color(0xFFF1F0EE),
    card = Color(0xFFFFFFFF),
    elevated = Color(0xFFFFFFFF),
    sunken = Color(0xFFF0EEEB),
    segment = Color(0xFFE4E2DE),
    segmentOn = Color(0xFFFFFFFF),
    fg = Color(0xFF1B1C1E),
    muted = Color(0xFF5F6267),
    subtle = Color(0xFF72757A),
    border = Color(0xFFE2E0DC),
    borderStrong = Color(0xFFCBC8C3),
    input = Color(0xFFDAD7D2),
    track = Color(0xFFE1DEDA),
    primary = Color(0xFFC93A03),
    onPrimary = Color(0xFFFFFFFF),
    primarySoft = Color(0xFFFBE6DC),
    primaryWash = Color(0x12C93A03),
    primaryRing = Color(0x59C93A03),
    glow = Color(0x1FFF5A1F),
    glowStrong = Color(0x40FF5A1F),
    joinWash = Color(0xFFFFF6F1),
    success = Color(0xFF1F7A4D),
    successSoft = Color(0xFFE4F4EB),
    successBg = Color(0x1F1F7A4D),
    successWash = Color(0x141F7A4D),
    successGlow = Color(0x401F7A4D),
    warning = Color(0xFFA15C00),
    warningSoft = Color(0xFFFCF0DC),
    warningBg = Color(0x24C77700),
    warningWash = Color(0x12C77700),
    warningRing = Color(0x59C77700),
    warningGlow = Color(0x42C77700),
    danger = Color(0xFFC4261D),
    dangerSoft = Color(0xFFFCEBEA),
    dangerBg = Color(0x1AC4261D),
    dangerWash = Color(0x0DC4261D),
    dangerRing = Color(0x4DC4261D),
    accent = Color(0xFFB8440F),
    accentSoft = Color(0xFFFDEBE1),
    info = Color(0xFF2467A8),
    infoSoft = Color(0xFFE6F0FA),
    ring = Color(0x0D1B1C1E),
    shadow = Color(0x24302418),
    shine = Color(0xB3FFFFFF),
    stage = Color(0xFFF6F4F2),
    street = Color(0xFFE8E5E1),
    artery = Color(0xFFDBD7D2),
    sos = Color(0xFFD92D20),
    pageTop = Color(0xFFFBFAF9),
    pageEnd = Color(0xFFE9E7E4),
    cardTop = Color(0xFFFFFFFF),
    cardEnd = Color(0xFFF9F8F6),
    raisedTop = Color(0xFFFFFFFF),
    raisedEnd = Color(0xFFEDEBE8),
    action = Color(0xFFDE450C),
    actionEnd = Color(0xFFCF3900),
    onAction = Color(0xFFFFFFFF),
    field = Color(0xFFFFFFFF),
    barTop = Color(0xFFFFFFFF),
    barEnd = Color(0xFFF6F4F2),
    barInk = Color(0xFF6B6E73),
    sheetTop = Color(0xFFFFFFFF),
    sheetEnd = Color(0xFFF6F4F2),
)

val DarkPalette = SaarthiPalette(
    dark = true,
    canvas = Color(0xFF1D1E20),
    card = Color(0xFF2C2E31),
    elevated = Color(0xFF2A2C2F),
    sunken = Color(0xFF1A1B1D),
    segment = Color(0xFF151618),
    segmentOn = Color(0xFF3A3C41),
    fg = Color(0xFFFFFFFF),
    muted = Color(0xFFA9ABAF),
    subtle = Color(0xFF94969B),
    border = Color(0x1FFFFFFF),
    borderStrong = Color(0x3DFFFFFF),
    input = Color(0x24FFFFFF),
    track = Color(0x1CFFFFFF),
    primary = Color(0xFFFF6B35),
    onPrimary = Color(0xFFFFFFFF),
    primarySoft = Color(0xFF3F2A21),
    primaryWash = Color(0x1FFF6B35),
    primaryRing = Color(0x80FF6B35),
    glow = Color(0x2EFF5A1F),
    glowStrong = Color(0x4DFF5A1F),
    joinWash = Color(0xFF2B2523),
    success = Color(0xFF8ADBA8),
    successSoft = Color(0xFF25382E),
    successBg = Color(0x248ADBA8),
    successWash = Color(0x1A8ADBA8),
    successGlow = Color(0x4D8ADBA8),
    warning = Color(0xFFF7BE4F),
    warningSoft = Color(0xFF3D3320),
    warningBg = Color(0x26F7BE4F),
    warningWash = Color(0x14F7BE4F),
    warningRing = Color(0x59F7BE4F),
    warningGlow = Color(0x4DF7BE4F),
    danger = Color(0xFFFF6F66),
    dangerSoft = Color(0xFF412524),
    dangerBg = Color(0x24FF6F66),
    dangerWash = Color(0x14FF6F66),
    dangerRing = Color(0x66FF6F66),
    accent = Color(0xFFFF9A6B),
    accentSoft = Color(0xFF3D2C24),
    info = Color(0xFF9CC2F5),
    infoSoft = Color(0xFF25303F),
    ring = Color(0x12FFFFFF),
    shadow = Color(0x66000000),
    shine = Color(0x0FFFFFFF),
    stage = Color(0xFF18191B),
    street = Color(0xFF26282B),
    artery = Color(0xFF303236),
    sos = Color(0xFFD92D20),
    pageTop = Color(0xFF2A2B2F),
    pageEnd = Color(0xFF151617),
    cardTop = Color(0xFF34363A),
    cardEnd = Color(0xFF26272A),
    raisedTop = Color(0xFF3A3E47),
    raisedEnd = Color(0xFF232529),
    action = Color(0xFFDE450C),
    actionEnd = Color(0xFFCF3900),
    onAction = Color(0xFFFFFFFF),
    field = Color(0xFF131416),
    barTop = Color(0xFF1B1C1E),
    barEnd = Color(0xFF0F1011),
    barInk = Color(0xFF9AA0A8),
    sheetTop = Color(0xFF303236),
    sheetEnd = Color(0xFF1A1B1D),
)

/**
 * The live map's own colours, in a dark and a light form.
 *
 * The map used to stay dark whatever the appearance setting said. It now
 * follows the setting — a driver who chose Light at midday was handed a
 * near-black map that sunlight washes out — so these come from the theme as
 * [LocalMapInk], and [MapInk] reads whichever the theme provides. The SOS and
 * assistant overlays still pin the dark form through [AlwaysDark].
 */
@Immutable
data class MapInkPalette(
    val ground: Color,
    val canvas: Color,
    /** A panel floating over the map — translucent, so the map shows at its edge. */
    val panel: Color,
    /** The same panel where it must be nearly opaque, such as the foot bar. */
    val panelSolid: Color,
    val panelRing: Color,
    val card: Color,
    val well: Color,
    val sunken: Color,
    val line: Color,
    val lineStrong: Color,
    /** A round button on a panel. */
    val button: Color,
    val fg: Color,
    val muted: Color,
    val subtle: Color,
    val soft: Color,
    val primary: Color,
    val primaryInk: Color,
    val primarySoft: Color,
    val onPrimary: Color,
    val success: Color,
    val warning: Color,
    val danger: Color,
    val accent: Color,
    val accentSoft: Color,
    /** A filter chip at rest, its outline and its text. */
    val chip: Color,
    val chipRing: Color,
    val chipInk: Color,
    /** A list row's divider on a sheet. */
    val rule: Color,
    /** The grab handle on a sheet. */
    val handle: Color,
    /** The OpenStreetMap credits, printed over the map. */
    val credit: Color,
    val shadow: Color,
)

val DarkMapInk = MapInkPalette(
    ground = Color(0xFF17181A),
    canvas = Color(0xFF1D1E20),
    panel = Color(0xF0282A2D),
    panelSolid = Color(0xF5202124),
    panelRing = Color(0x12FFFFFF),
    card = Color(0xFF2C2E31),
    well = Color(0xFF232529),
    sunken = Color(0xFF33363B),
    line = Color(0x12FFFFFF),
    lineStrong = Color(0x14FFFFFF),
    button = Color(0x14FFFFFF),
    fg = Color(0xFFFFFFFF),
    muted = Color(0xFFA9ABAF),
    subtle = Color(0xFF94969B),
    soft = Color(0xFFD5D7DA),
    primary = Color(0xFFFF6B35),
    primaryInk = Color(0xFFFF9A6B),
    primarySoft = Color(0xFF3F2A21),
    onPrimary = Color(0xFFFFFFFF),
    success = Color(0xFF8ADBA8),
    warning = Color(0xFFF7BE4F),
    danger = Color(0xFFFF6F66),
    accent = Color(0xFFFF9A6B),
    accentSoft = Color(0xFF3D2C24),
    chip = Color(0xFF2A2C2F),
    chipRing = Color(0xFF3A3C41),
    chipInk = Color(0xFFD5D7DA),
    rule = Color(0xFF35373B),
    handle = Color(0xFF55585E),
    credit = Color(0x80FFFFFF),
    shadow = Color(0xB3000000),
)

val LightMapInk = MapInkPalette(
    ground = Color(0xFFF1F0EE),
    canvas = Color(0xFFF1F0EE),
    panel = Color(0xF0FFFFFF),
    panelSolid = Color(0xFAFFFFFF),
    panelRing = Color(0x141B1C1E),
    card = Color(0xFFFFFFFF),
    well = Color(0xFFF0EEEB),
    sunken = Color(0xFFE8E5E1),
    line = Color(0x141B1C1E),
    lineStrong = Color(0x1F1B1C1E),
    button = Color(0x0F1B1C1E),
    fg = Color(0xFF1B1C1E),
    muted = Color(0xFF5F6267),
    subtle = Color(0xFF72757A),
    soft = Color(0xFF3A3C41),
    primary = Color(0xFFC93A03),
    primaryInk = Color(0xFFC93A03),
    primarySoft = Color(0xFFFBE6DC),
    onPrimary = Color(0xFFFFFFFF),
    success = Color(0xFF1F7A4D),
    warning = Color(0xFFA15C00),
    danger = Color(0xFFC4261D),
    accent = Color(0xFFB8440F),
    accentSoft = Color(0xFFFDEBE1),
    chip = Color(0xFFF4F2EF),
    chipRing = Color(0xFFE2E0DC),
    chipInk = Color(0xFF4A4D52),
    rule = Color(0xFFECEAE6),
    handle = Color(0xFFCBC8C3),
    credit = Color(0x991B1C1E),
    shadow = Color(0x2E302418),
)

val LocalMapInk = staticCompositionLocalOf { DarkMapInk }

/** The map's colours for the current theme. */
val MapInk: MapInkPalette
    @Composable @ReadOnlyComposable get() = LocalMapInk.current

/** The brand colours, which are the same in both themes. */
object Brand {
    /** The graphite a hero card is made of, and the ink on a white button. */
    val nightDeep = Color(0xFF17181A)
    val night = Color(0xFF232427)
    val nightBright = Color(0xFF34363A)
    /** The warm corner of a hero card. */
    val ember = Color(0xFF8A3513)
    val saffron = Color(0xFFFF5A1F)
    val saffronSoft = Color(0xFFFF9A6B)
    val green = Color(0xFF02783F)
    val greenBright = Color(0xFF028C48)
    val live = Color(0xFF8ADBA8)
    val sosDeep = Color(0xFF97201A)
    val sosNight = Color(0xFF3F0A08)
    val sosBlack = Color(0xFF1B0403)
    val sosBanner = Color(0xFFD92D20)
}
