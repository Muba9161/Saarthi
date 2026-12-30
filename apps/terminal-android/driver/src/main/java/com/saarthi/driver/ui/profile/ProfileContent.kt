package com.saarthi.driver.ui.profile

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.saarthi.core.voice.canListenQuietly
import com.saarthi.design.Appearance
import com.saarthi.design.Aurora
import com.saarthi.design.Avatar
import com.saarthi.design.Brand
import com.saarthi.design.ButtonTone
import com.saarthi.design.GroupLabel
import com.saarthi.design.InfoRow
import com.saarthi.design.LineIcon
import com.saarthi.design.LinkButton
import com.saarthi.design.LiveDot
import com.saarthi.design.Lucide
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.SaarthiButton
import com.saarthi.design.SaarthiSwitch
import com.saarthi.design.brandGradient
import com.saarthi.design.card
import com.saarthi.design.pressable
import com.saarthi.design.rise
import com.saarthi.design.stagger
import com.saarthi.driver.R
import com.saarthi.driver.data.DriverPreferences
import com.saarthi.driver.festive.FestiveLooksSetting
import com.saarthi.driver.ui.DriverViewModel
import com.saarthi.driver.ui.common.rememberSaarthiPhoto
import com.saarthi.driver.ui.score.ScoreCard
import com.saarthi.phone.LanguageRows
import com.saarthi.phone.PhonePreferences

/** What the profile shows about the shift, when there is one. */
class ShiftDetails(val plate: String, val stateWord: String, val hoursToday: String)

/** What the profile can ask its host to do. */
class ProfileActions(
    val addLicence: () -> Unit,
    val joinFleet: () -> Unit,
    val fullMap: () -> Unit,
    val signOut: () -> Unit,
    val toast: (String) -> Unit,
    /** Opens My score; only a shift has one, since the score is fetched over the vehicle's pairing. */
    val openScore: (() -> Unit)? = null,
)

/**
 * Profile and settings, as a column the host scrolls — the Profile tab on a
 * shift, and the sheet behind the avatar before one ([shift] null).
 */
@Composable
fun ProfileContent(
    driver: DriverViewModel,
    preferences: DriverPreferences,
    shift: ShiftDetails?,
    actions: ProfileActions,
    modifier: Modifier = Modifier,
) {
    val c = Saarthi.colors
    val account by driver.account.collectAsState()
    val fleet by driver.fleet.collectAsState()
    val licenceMissing by driver.licenceMissing.collectAsState()
    val business by driver.business.collectAsState()
    val busy by driver.busy.collectAsState()
    val problem by driver.error.collectAsState()
    val instruments by preferences.instruments.collectAsState()
    val wakeWord by preferences.wakeWord.collectAsState()
    val context = LocalContext.current
    val phone = PhonePreferences.from(context)
    val appearance by phone.appearance.collectAsState()

    Column(modifier, verticalArrangement = Arrangement.spacedBy(14.dp)) {
        BrandCard(
            name = account?.name.orEmpty(),
            email = account?.email.orEmpty(),
            photo = rememberSaarthiPhoto(account?.avatarUrl, AVATAR_SIZE),
            cover = rememberSaarthiPhoto(account?.coverUrl, COVER_EDGE),
            status = shift?.let { stringResource(R.string.profile_on_vehicle, it.plate) } ?: stringResource(R.string.profile_not_signed_on),
            live = shift != null,
            modifier = Modifier.rise(),
        )

        if (shift == null && fleet?.joined == false) {
            JoinCard(actions.joinFleet, Modifier.rise(stagger(1)))
        }

        val openScore = actions.openScore
        if (shift != null && openScore != null) {
            ScoreCard(openScore, Modifier.rise(stagger(1)))
        }

        GroupLabel(stringResource(R.string.profile_work), Modifier.rise(stagger(2)))
        Column(Modifier.card().rise(stagger(2))) {
            val joined = fleet?.joined == true
            WorkRow(
                Lucide.users,
                stringResource(R.string.profile_fleet),
                fleet?.name?.takeIf { joined } ?: stringResource(R.string.profile_no_fleet),
                highlighted = joined,
            )
            WorkRow(
                Lucide.truck,
                stringResource(R.string.profile_vehicle),
                shift?.let { stringResource(R.string.profile_vehicle_value, it.plate, it.stateWord) }
                    ?: stringResource(R.string.profile_no_vehicle),
            )
            if (shift != null) {
                WorkRow(Lucide.timer, stringResource(R.string.profile_hours), stringResource(R.string.profile_hours_value, shift.hoursToday))
            }
            if (licenceMissing) {
                WorkRow(Lucide.creditCard, stringResource(R.string.field_licence), stringResource(R.string.profile_licence_missing)) {
                    LinkButton(stringResource(R.string.licence_add), actions.addLicence, style = SType.smallStrong)
                }
            }
        }

        business?.let { own ->
            Column(Modifier.card().rise(stagger(3))) {
                SettingRow(
                    icon = Lucide.briefcase,
                    accent = true,
                    title = stringResource(R.string.profile_open_business),
                    subtitle = problem ?: own.name,
                    divider = false,
                    onClick = { if (!busy) driver.openBusiness() },
                ) {
                    LineIcon(Lucide.chevronRight, size = 18.dp, color = c.subtle)
                }
            }
        }

        GroupLabel(stringResource(R.string.profile_map), Modifier.rise(stagger(3)))
        Column(Modifier.card().rise(stagger(3))) {
            val label = stringResource(R.string.profile_instruments)
            val shownToast = stringResource(R.string.toast_instruments_on)
            val hiddenToast = stringResource(R.string.toast_instruments_off)
            SettingRow(
                icon = Lucide.gauge,
                accent = true,
                title = label,
                subtitle = stringResource(if (instruments) R.string.profile_instruments_on else R.string.profile_instruments_off),
                divider = shift != null,
            ) {
                SaarthiSwitch(instruments, { on ->
                    preferences.setInstruments(on)
                    actions.toast(if (on) shownToast else hiddenToast)
                }, label)
            }
            if (shift != null) {
                SettingRow(
                    icon = Lucide.maximize,
                    title = stringResource(R.string.map_full),
                    subtitle = stringResource(R.string.profile_full_map_sub),
                    divider = false,
                    onClick = actions.fullMap,
                ) {
                    LineIcon(Lucide.chevronRight, size = 18.dp, color = c.subtle)
                }
            }
        }

        GroupLabel(stringResource(R.string.assistant_title), Modifier.rise(stagger(4)))
        Column(Modifier.card().rise(stagger(4))) {
            val label = stringResource(R.string.profile_wake_word)
            val onToast = stringResource(R.string.toast_wake_word_on)
            val offToast = stringResource(R.string.toast_wake_word_off)
            // Only phones with offline speech can listen for the phrase without chiming.
            val possible = remember { canListenQuietly(context) }
            SettingRow(
                icon = Lucide.mic,
                accent = true,
                title = label,
                subtitle = stringResource(
                    when {
                        !possible -> R.string.profile_wake_word_unavailable
                        wakeWord -> R.string.profile_wake_word_on
                        else -> R.string.profile_wake_word_off
                    },
                ),
                divider = false,
            ) {
                SaarthiSwitch(wakeWord && possible, { on ->
                    preferences.setWakeWord(on)
                    actions.toast(if (on) onToast else offToast)
                }, label, enabled = possible)
            }
        }

        GroupLabel(stringResource(R.string.profile_appearance), Modifier.rise(stagger(5)))
        AppearancePicker(appearance, phone::setAppearance, Modifier.rise(stagger(5)))
        FestiveLooksSetting(actions.toast, Modifier.rise(stagger(5)))

        GroupLabel(stringResource(R.string.profile_language), Modifier.rise(stagger(6)))
        LanguageRows(Modifier.rise(stagger(6)))

        GroupLabel(stringResource(R.string.profile_security), Modifier.rise(stagger(7)))
        SecurityCard(phone, Modifier.rise(stagger(7)))

        SaarthiButton(
            stringResource(R.string.profile_sign_out),
            actions.signOut,
            Modifier
                .padding(top = 14.dp)
                .rise(stagger(8)),
            tone = ButtonTone.DANGER_OUTLINE,
            leading = Lucide.logout,
        )
        Text(
            stringResource(R.string.profile_sign_out_note),
            style = SType.small,
            color = c.subtle,
            modifier = Modifier
                .padding(horizontal = 4.dp)
                .rise(stagger(7)),
        )
    }
}

/**
 * The driver on the brand panel: photo or initials, name, email and where they are.
 *
 * Their banner, when they have set one, fills the panel behind a dark scrim so
 * the white text stays legible over any picture. Until it loads, and when
 * there is none, the panel keeps its brand gradient.
 */
@Composable
private fun BrandCard(
    name: String,
    email: String,
    photo: ImageBitmap?,
    cover: ImageBitmap?,
    status: String,
    live: Boolean,
    modifier: Modifier,
) {
    val shape = RoundedCornerShape(28.dp)
    Box(
        modifier
            .fillMaxWidth()
            .clip(shape)
            .brandGradient(shape),
    ) {
        if (cover != null) {
            Image(
                cover,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.matchParentSize(),
            )
            Box(
                Modifier
                    .matchParentSize()
                    .background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.28f), Color.Black.copy(alpha = 0.62f)))),
            )
        } else {
            Aurora()
        }
        Row(
            Modifier.padding(22.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Avatar(name.ifBlank { "S" }, size = AVATAR_SIZE, fontSize = 22.sp, photo = photo)
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(name, style = SType.sheetTitle.copy(letterSpacing = (-0.03).em), color = Color.White, maxLines = 1)
                if (email.isNotBlank()) {
                    Text(email, style = SType.small, color = Color.White.copy(alpha = 0.75f), maxLines = 1)
                }
                Row(
                    Modifier
                        .clip(CircleShape)
                        .background(Color.White.copy(alpha = 0.14f))
                        .border(1.dp, Color.White.copy(alpha = 0.18f), CircleShape)
                        .padding(horizontal = 10.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    LiveDot(
                        if (live) Brand.live else Color.White.copy(alpha = 0.55f),
                        size = 7.dp,
                        breathing = live,
                    )
                    Text(status, style = SType.captionStrong, color = Color.White)
                }
            }
        }
    }
}

/** "You are not in a fleet yet" — the way into a fleet before any vehicle can be found. */
@Composable
private fun JoinCard(onJoin: () -> Unit, modifier: Modifier) {
    val c = Saarthi.colors
    val shape = RoundedCornerShape(20.dp)
    Column(
        modifier
            .fillMaxWidth()
            .clip(shape)
            .background(c.joinWash)
            .border(1.dp, c.primaryRing, shape)
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            Box(
                Modifier
                    .clip(RoundedCornerShape(14.dp))
                    .brandGradient(RoundedCornerShape(14.dp))
                    .padding(12.dp),
            ) {
                LineIcon(Lucide.users, size = 20.dp, color = Color.White)
            }
            Column {
                Text(stringResource(R.string.profile_join_title), style = SType.cardTitle, color = c.fg)
                Text(stringResource(R.string.profile_join_body), style = SType.small, color = c.muted)
            }
        }
        SaarthiButton(stringResource(R.string.profile_join_action), onJoin, height = 52.dp)
    }
}

/** One fact about the driver's work, as a row of the card. */
@Composable
private fun WorkRow(
    icon: String,
    label: String,
    value: String,
    highlighted: Boolean = false,
    trailing: (@Composable () -> Unit)? = null,
) {
    val c = Saarthi.colors
    InfoRow(
        icon,
        value,
        label,
        Modifier.padding(horizontal = 16.dp),
        ink = if (highlighted) c.success else c.fg,
        divider = true,
        control = trailing,
    )
}

/** A setting: icon, what it is, how it is set now, and its control. */
@Composable
internal fun SettingRow(
    icon: String,
    title: String,
    subtitle: String?,
    divider: Boolean,
    accent: Boolean = false,
    onClick: (() -> Unit)? = null,
    control: @Composable () -> Unit,
) {
    val c = Saarthi.colors
    InfoRow(
        icon,
        title,
        subtitle,
        Modifier.padding(horizontal = 16.dp),
        ink = if (accent) c.primary else c.fg,
        divider = divider,
        onClick = onClick,
        control = control,
    )
}

/** Phone, Light or Dark — with a swatch of each, and a word on why the map stays dark. */
@Composable
private fun AppearancePicker(
    current: Appearance,
    onPick: (Appearance) -> Unit,
    modifier: Modifier,
) {
    val c = Saarthi.colors
    Column(
        modifier
            .card()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Appearance.entries.forEach { option ->
                val on = option == current
                val shape = RoundedCornerShape(16.dp)
                Column(
                    Modifier
                        .weight(1f)
                        .height(92.dp)
                        .clip(shape)
                        .background(if (on) c.primaryWash else c.sunken)
                        .then(if (on) Modifier.border(2.dp, c.primary, shape) else Modifier)
                        .pressable(role = Role.RadioButton, scale = 0.96f) { onPick(option) },
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterVertically),
                ) {
                    Swatch(option)
                    Text(
                        stringResource(
                            when (option) {
                                Appearance.PHONE -> R.string.appearance_phone
                                Appearance.LIGHT -> R.string.appearance_light
                                Appearance.DARK -> R.string.appearance_dark
                            },
                        ),
                        style = SType.small.copy(fontWeight = if (on) FontWeight.SemiBold else FontWeight.Medium),
                        color = if (on) c.fg else c.muted,
                    )
                }
            }
        }
        Text(stringResource(R.string.profile_appearance_note), style = SType.small, color = c.subtle)
    }
}

@Composable
private fun Swatch(option: Appearance) {
    val shape = RoundedCornerShape(9.dp)
    val light = Color.White
    val dark = Color(0xFF161618)
    Box(
        Modifier
            .clip(shape)
            .border(1.dp, Saarthi.colors.borderStrong, shape)
            .then(
                when (option) {
                    Appearance.LIGHT -> Modifier.background(light)
                    Appearance.DARK -> Modifier.background(dark)
                    Appearance.PHONE -> Modifier.background(
                        Brush.linearGradient(
                            0.5f to light,
                            0.5f to dark,
                        ),
                    )
                },
            )
            .padding(horizontal = 23.dp, vertical = 16.dp),
    )
}

/** The driver's photo on the brand panel. */
private val AVATAR_SIZE = 64.dp

/** Decode edge for the banner: the panel is the width of the screen, less its margins. */
private val COVER_EDGE = 480.dp
