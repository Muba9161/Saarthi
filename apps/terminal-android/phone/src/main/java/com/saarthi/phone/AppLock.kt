package com.saarthi.phone

import android.content.Context
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.saarthi.design.AlwaysDark
import com.saarthi.design.BrandMark
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.SaarthiButton
import com.saarthi.design.UnlockDisc
import com.saarthi.design.page
import com.saarthi.design.rise
import com.saarthi.design.stagger

/**
 * Fingerprint, face, or the phone's own screen lock — whichever the person
 * has set up. Saarthi never sees any of them: Android checks, and answers
 * yes or no.
 */
private const val AUTHENTICATORS = BIOMETRIC_WEAK or DEVICE_CREDENTIAL

/**
 * Whether the person has passed App lock in this process.
 *
 * Kept for the life of the process, never in an activity's saved state. A saved
 * "unlocked" outlived Android killing the app in the background: the activity
 * was rebuilt from it and opened without asking, and the one-minute relock
 * could not fire either, because its clock restarted at zero in the new
 * process. A new process now always asks; a language change, which rebuilds
 * the activity in the same process, does not.
 */
object AppLockSession {
    @Volatile
    var unlocked: Boolean = false
}

/** Whether this phone can lock the app at all: something must be enrolled. */
fun canLockApp(context: Context): Boolean =
    BiometricManager.from(context).canAuthenticate(AUTHENTICATORS) == BiometricManager.BIOMETRIC_SUCCESS

/**
 * Ask Android to confirm it is the person. [onResult] is false for a cancel
 * as well as a failure — backing out is a decision, not an error.
 */
fun confirmPerson(context: Context, title: String, subtitle: String, onResult: (Boolean) -> Unit) {
    val activity = context as? FragmentActivity ?: return onResult(false)
    val prompt = BiometricPrompt(
        activity,
        ContextCompat.getMainExecutor(context),
        object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) = onResult(true)
            override fun onAuthenticationError(code: Int, message: CharSequence) = onResult(false)
        },
    )
    // No negative button: with the screen lock allowed, Android provides the way out.
    prompt.authenticate(
        BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setSubtitle(subtitle)
            .setAllowedAuthenticators(AUTHENTICATORS)
            .build(),
    )
}

/**
 * The app, locked: who it is waiting for and one way in. The prompt opens by
 * itself on arrival, and again from the fingerprint or the button after a cancel.
 */
@Composable
fun LockScreen(name: String, onUnlocked: () -> Unit) = AlwaysDark {
    val c = Saarthi.colors
    val context = LocalContext.current
    val promptTitle = stringResource(R.string.lock_prompt_title)
    val promptSubtitle = stringResource(R.string.lock_prompt_subtitle)
    val ask = {
        confirmPerson(context, promptTitle, promptSubtitle) { ok ->
            if (ok) onUnlocked()
        }
    }
    LaunchedEffect(Unit) { ask() }
    Column(
        Modifier
            .fillMaxSize()
            .page()
            .windowInsetsPadding(WindowInsets.systemBars)
            .padding(start = 22.dp, end = 22.dp, bottom = 20.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            BrandMark(74.dp, Modifier.rise())
            Text(
                if (name.isBlank()) stringResource(R.string.lock_locked) else stringResource(R.string.lock_welcome, name),
                style = SType.display,
                color = c.fg,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 32.dp).rise(stagger(1)),
            )
            Text(
                stringResource(R.string.lock_body),
                style = SType.lead,
                color = c.fg.copy(alpha = 0.84f),
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 18.dp, bottom = 66.dp).rise(stagger(2)),
            )
            UnlockDisc(stringResource(R.string.lock_unlock), onClick = ask, modifier = Modifier.padding(bottom = 26.dp).rise(stagger(3)))
        }
        SaarthiButton(stringResource(R.string.lock_unlock), onClick = ask, modifier = Modifier.rise(stagger(4)))
    }
}
