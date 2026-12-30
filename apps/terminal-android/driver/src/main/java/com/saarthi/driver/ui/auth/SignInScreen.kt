package com.saarthi.driver.ui.auth

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.saarthi.design.BrandMark
import com.saarthi.design.LineIcon
import com.saarthi.design.LinkButton
import com.saarthi.design.Lucide
import com.saarthi.design.NoticeCard
import com.saarthi.design.NoticeTone
import com.saarthi.design.PasswordField
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.SaarthiButton
import com.saarthi.design.SaarthiField
import com.saarthi.design.StepScreen
import com.saarthi.design.rise
import com.saarthi.design.stagger
import com.saarthi.driver.R

/**
 * The one way in, for everybody: owners, families, sellers and drivers alike.
 * Which home opens afterwards is the account's business, not a question here.
 */
@Composable
internal fun SignInScreen(
    form: AuthForm,
    error: String?,
    notice: String?,
    sendingForgot: Boolean,
    onSignIn: () -> Unit,
    onForgot: () -> Unit,
    onCreate: () -> Unit,
    onLanguage: () -> Unit,
) {
    val c = Saarthi.colors
    // Back from a refusal, the message is what to look at: a keyboard would cover it.
    val emailFocus = rememberAutoFocus(open = error == null)
    val passwordFocus = remember { FocusRequester() }
    val emailReady = looksLikeEmail(form.email)
    val ready = emailReady && form.password.isNotEmpty()
    val typing = rememberKeyboardOpen()

    StepScreen(padding = PaddingValues(start = 22.dp, end = 22.dp, top = 12.dp, bottom = 20.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            BrandMark(56.dp)
            LanguageChip(onLanguage)
        }
        // The middle scrolls, so a small phone with the keyboard open still reaches the button.
        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(top = if (typing) 8.dp else 44.dp, bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(stringResource(R.string.signin_email_title), style = SType.display, color = c.fg, modifier = Modifier.rise(stagger(1)))
            Text(stringResource(R.string.signin_email_lead), style = SType.lead, color = c.fg.copy(alpha = 0.84f), modifier = Modifier.rise(stagger(2)))
            SaarthiField(
                value = form.email,
                onValueChange = { form.email = it },
                label = stringResource(R.string.field_email),
                leading = Lucide.mail,
                valid = emailReady,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, autoCorrectEnabled = false, imeAction = ImeAction.Next),
                keyboardActions = KeyboardActions(onNext = { passwordFocus.requestFocus() }),
                focus = emailFocus,
                modifier = Modifier.padding(top = 6.dp).rise(stagger(3)),
            )
            PasswordField(
                value = form.password,
                onValueChange = { form.password = it },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = { if (ready) onSignIn() }),
                focus = passwordFocus,
                modifier = Modifier.rise(stagger(4)),
            )
            LinkButton(
                stringResource(if (sendingForgot) R.string.signin_forgot_sending else R.string.signin_forgot),
                // Without an address there is nobody to send the link to: ask for it instead.
                onClick = { if (emailReady) onForgot() else emailFocus.requestFocus() },
                enabled = !sendingForgot,
                style = SType.body,
                modifier = Modifier.align(Alignment.End).rise(stagger(4)),
            )
            SaarthiButton(stringResource(R.string.welcome_sign_in), onSignIn, Modifier.rise(stagger(5)), enabled = ready)
            AuthError(error)
            notice?.let { NoticeCard(it, NoticeTone.INFO, Modifier.rise(), icon = Lucide.mail) }
        }
        // The keyboard needs the room these two take, or it hides the button.
        if (!typing) {
            Row(
                Modifier
                    .fillMaxWidth()
                    .rise(stagger(6))
                    .clip(RoundedCornerShape(20.dp))
                    .background(c.sunken)
                    .padding(horizontal = 15.dp, vertical = 13.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                LineIcon(Lucide.route, size = 21.dp, color = c.primary, stroke = 1.8f)
                Text(stringResource(R.string.signin_home_note), style = SType.body, color = c.fg.copy(alpha = 0.84f), modifier = Modifier.weight(1f))
            }
            OtherDoor(stringResource(R.string.signin_new_prompt), stringResource(R.string.welcome_create), onCreate, Modifier.rise(stagger(7)))
        }
    }
}
