package com.saarthi.driver.ui.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.saarthi.design.BrandMark
import com.saarthi.design.BrandSpinner
import com.saarthi.design.ButtonTone
import com.saarthi.design.LinkButton
import com.saarthi.design.Lucide
import com.saarthi.design.NoticeCard
import com.saarthi.design.NoticeTone
import com.saarthi.design.PinDots
import com.saarthi.design.PinKeypad
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.SaarthiButton
import com.saarthi.design.page
import com.saarthi.design.popIn
import com.saarthi.design.rise
import com.saarthi.design.stagger
import com.saarthi.driver.R
import com.saarthi.driver.data.QuickLoginPolicy
import com.saarthi.driver.data.QuickLoginStore
import com.saarthi.driver.ui.DriverViewModel
import com.saarthi.phone.R as PhoneR

/**
 * The one last unlock of a credential the retired Quick Login sealed.
 *
 * Only a driver who set a PIN or fingerprint before App lock replaced Quick
 * Login ever sees this, and only once; see `DriverViewModel.Stage.Locked`.
 *
 * The session is intact — this is not a sign-in — but its credential is sealed
 * behind a Keystore key that a PIN or a fingerprint opens. The fingerprint is
 * offered without being asked, once; the PIN pad is always underneath, because
 * sensors fail in the wet and in gloves. "Use password instead" is always on
 * screen: a forgotten PIN must never cost a shift.
 */
@Composable
fun UnlockScreen(viewModel: DriverViewModel, methods: QuickLoginStore.Enabled) {
    val context = LocalContext.current
    val c = Saarthi.colors
    val busy by viewModel.busy.collectAsState()
    val error by viewModel.error.collectAsState()
    val account by viewModel.account.collectAsState()
    val live by viewModel.quickLoginMethods.collectAsState()

    // Believe the store once it has spoken — including when it says a method
    // has just been switched off because its key was invalidated.
    var heard by remember { mutableStateOf(false) }
    LaunchedEffect(live) { heard = true }
    val current = if (heard) live else methods
    val biometricUsable = current.biometrics && biometricsAvailable(context)

    var pin by remember { mutableStateOf("") }
    var shake by remember { mutableIntStateOf(0) }
    var prompted by remember { mutableStateOf(false) }

    LaunchedEffect(biometricUsable) {
        if (biometricUsable && !prompted) {
            prompted = true
            promptForBiometric(context, viewModel)
        }
    }
    // A refusal shakes the dots, the way a wrong PIN feels on any phone.
    LaunchedEffect(error) { if (error != null) shake++ }

    if (busy) {
        RestoringScreen()
        return
    }

    val name = account?.name.orEmpty()
    val firstName = name.trim().substringBefore(' ').ifBlank { name }

    Column(
        Modifier
            .fillMaxSize()
            .page()
            .windowInsetsPadding(WindowInsets.navigationBars)
            .padding(bottom = 20.dp),
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .windowInsetsPadding(WindowInsets.statusBars)
                .padding(start = 22.dp, end = 22.dp, top = 28.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            BrandMark(74.dp, Modifier.rise())
            Text(
                stringResource(PhoneR.string.lock_welcome, firstName),
                style = SType.display,
                color = c.fg,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 26.dp).rise(stagger(1)),
            )
            Text(
                stringResource(R.string.unlock_lead),
                style = SType.lead,
                color = c.muted,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 10.dp).rise(stagger(2)),
            )
        }

        Column(
            Modifier
                .weight(1f)
                .padding(horizontal = 20.dp),
        ) {
            if (current.pin) {
                PinDots(
                    entered = pin.length,
                    shakeKey = shake,
                    modifier = Modifier
                        .padding(top = 26.dp, bottom = 22.dp)
                        .rise(stagger(4)),
                )
                PinKeypad(
                    onDigit = { digit ->
                        if (pin.length < QuickLoginPolicy.PIN_LENGTH) {
                            pin += digit
                            if (pin.length == QuickLoginPolicy.PIN_LENGTH) {
                                viewModel.unlockWithPin(pin)
                                pin = ""
                            }
                        }
                    },
                    onBackspace = { pin = pin.dropLast(1) },
                    modifier = Modifier.rise(stagger(5)),
                )
            }
            error?.let {
                NoticeCard(it, NoticeTone.DANGER, Modifier.padding(top = 16.dp))
            }
            Spacer(Modifier.weight(1f))
            if (biometricUsable) {
                SaarthiButton(
                    stringResource(R.string.unlock_biometric),
                    { promptForBiometric(context, viewModel) },
                    Modifier.rise(stagger(6)),
                    tone = ButtonTone.SECONDARY,
                    leading = Lucide.fingerprint,
                    leadingTint = c.primary,
                )
            }
            LinkButton(
                stringResource(R.string.unlock_password),
                viewModel::signOut,
                Modifier
                    .align(Alignment.CenterHorizontally)
                    .rise(stagger(7)),
                weight = FontWeight.SemiBold,
            )
        }
    }
}

/** "Restoring your session…" while an unlocked credential is checked with the server. */
@Composable
internal fun RestoringScreen() {
    val c = Saarthi.colors
    Column(
        Modifier
            .fillMaxSize()
            .page(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(26.dp, Alignment.CenterVertically),
    ) {
        BrandSpinner(size = 132.dp, modifier = Modifier.popIn())
        Text(
            stringResource(R.string.unlock_restoring),
            style = SType.headerTitle.copy(fontSize = 19.sp),
            color = c.fg,
            modifier = Modifier.rise(stagger(2)),
        )
    }
}
