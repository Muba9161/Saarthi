package com.saarthi.owner.ui.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.saarthi.design.AppName
import com.saarthi.design.Appearance
import com.saarthi.design.ButtonTone
import com.saarthi.design.GroupLabel
import com.saarthi.design.InfoRow
import com.saarthi.design.Lucide
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.SaarthiButton
import com.saarthi.design.SaarthiSwitch
import com.saarthi.design.SegmentedControl
import com.saarthi.design.card
import com.saarthi.design.rise
import com.saarthi.design.stagger
import com.saarthi.design.tabBarClearance
import com.saarthi.owner.R
import com.saarthi.owner.data.SessionStore
import com.saarthi.owner.festive.FestiveStore
import com.saarthi.owner.network.AccountApi
import com.saarthi.owner.network.OwnerApi
import com.saarthi.owner.network.PlacesApi
import com.saarthi.owner.ui.common.headerClearance
import com.saarthi.owner.ui.festive.FestiveLooksRow
import com.saarthi.owner.ui.shell.LocalAppDoors
import com.saarthi.owner.ui.shell.LocalNavigator
import com.saarthi.phone.AppLockSession
import com.saarthi.phone.Language
import com.saarthi.phone.PhonePreferences
import com.saarthi.phone.canLockApp
import com.saarthi.phone.confirmPerson

/**
 * Who is signed in, the plan, verification and profile the web holds for
 * them, how the app looks, where to get help, and the way out.
 *
 * The plan is named so the owner can see what the business is on; changing
 * it happens on the web, and this screen does not offer it.
 */
@Composable
fun AccountScreen(
    account: SessionStore.Account,
    preferences: PhonePreferences,
    versionName: String,
    festive: FestiveStore,
    api: OwnerApi,
    places: PlacesApi,
    onSignOut: () -> Unit,
) {
    val c = Saarthi.colors
    val navigator = LocalNavigator.current
    val doors = LocalAppDoors.current
    val accountApi = remember(api) { AccountApi(api) }
    val appearance by preferences.appearance.collectAsStateWithLifecycle()
    var signingOut by remember { mutableStateOf(false) }
    var reload by remember { mutableIntStateOf(0) }

    // The photo and cover may have changed on the web since the session was read.
    LaunchedEffect(Unit) { runCatching { api.refreshSession() } }

    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(start = 22.dp, end = 22.dp, top = headerClearance(), bottom = tabBarClearance()),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        ProfileHeader(account, Modifier.rise())

        Column(Modifier.fillMaxWidth().rise(stagger(1)).card().padding(horizontal = 16.dp, vertical = 5.dp)) {
            if (account.businesses.size > 1) {
                InfoRow(Lucide.homes, stringResource(R.string.people_account_businesses), account.organizationName, divider = true) {
                    navigator.push("businesses") { BusinessesScreen(account, api) }
                }
            }
            doors.driverScreens?.let { open ->
                InfoRow(
                    Lucide.navigation,
                    stringResource(R.string.people_driver_screens),
                    doors.problem ?: stringResource(R.string.people_driver_screens_detail),
                    divider = true,
                ) { if (!doors.opening) open() }
            }
            InfoRow(
                Lucide.languages,
                stringResource(R.string.people_account_language),
                detail = null,
                end = Language.current(LocalContext.current)?.nativeName ?: stringResource(R.string.people_account_language_phone_default),
                endColor = c.muted,
                divider = true,
            ) {
                navigator.push("language") { LanguageScreen() }
            }
            AppLockRow(preferences)
            FestiveLooksRow(festive)
            InfoRow(Lucide.key, stringResource(R.string.people_account_change_password), stringResource(R.string.people_account_change_password_detail)) {
                navigator.push("change-password") { PasswordScreen(accountApi) {} }
            }
        }

        GroupLabel(stringResource(R.string.people_account_appearance))
        SegmentedControl(
            options = listOf(
                stringResource(R.string.people_account_appearance_phone),
                stringResource(R.string.people_account_appearance_light),
                stringResource(R.string.people_account_appearance_dark),
            ),
            selected = appearance.ordinal,
            onSelect = { preferences.setAppearance(Appearance.entries[it]) },
            modifier = Modifier.rise(stagger(2)),
        )

        AccountDetails(account, api, places, reload, onReload = { reload++ })

        HelpLinks()

        SaarthiButton(
            stringResource(R.string.people_sign_out),
            onClick = {
                signingOut = true
                onSignOut()
            },
            busy = signingOut,
            busyText = stringResource(R.string.people_account_signing_out),
            tone = ButtonTone.DANGER_OUTLINE,
            leading = Lucide.logout,
            modifier = Modifier.padding(top = 10.dp).rise(stagger(3)),
        )

        Text(
            "${AppName.FULL} $versionName",
            style = SType.caption,
            color = c.subtle,
            textAlign = TextAlign.Center,
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 8.dp),
        )
    }
}

/**
 * App lock: fingerprint, face or the phone's screen lock before the app opens.
 *
 * Switching it on asks once first — a switch that says the app is locked
 * should not be believable until the phone has recognised its owner.
 */
@Composable
private fun AppLockRow(preferences: PhonePreferences) {
    val context = LocalContext.current
    val on by preferences.appLock.collectAsStateWithLifecycle()
    val available = remember { canLockApp(context) }
    val promptTitle = stringResource(R.string.people_account_app_lock_prompt_title)
    val promptSubtitle = stringResource(R.string.people_account_app_lock_prompt_subtitle)
    InfoRow(
        Lucide.fingerprint,
        stringResource(R.string.people_account_app_lock),
        stringResource(if (available) R.string.people_account_app_lock_detail else R.string.people_account_app_lock_unavailable),
        divider = true,
        control = {
            SaarthiSwitch(
                checked = on,
                enabled = available,
                label = stringResource(R.string.people_account_app_lock),
                onCheckedChange = { wanted ->
                    if (!wanted) {
                        preferences.setAppLock(false)
                    } else {
                        confirmPerson(context, promptTitle, promptSubtitle) { ok ->
                            if (ok) {
                                // Just confirmed: do not ask again until the app is away or restarted.
                                AppLockSession.unlocked = true
                                preferences.setAppLock(true)
                            }
                        }
                    }
                },
            )
        },
    )
}
