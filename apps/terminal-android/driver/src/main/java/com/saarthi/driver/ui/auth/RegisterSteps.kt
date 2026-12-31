package com.saarthi.driver.ui.auth

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.saarthi.design.Brand
import com.saarthi.design.ButtonTone
import com.saarthi.design.Ease
import com.saarthi.design.Eyebrow
import com.saarthi.design.LineIcon
import com.saarthi.design.LinkButton
import com.saarthi.design.Lucide
import com.saarthi.design.MobilePrefix
import com.saarthi.design.PasswordField
import com.saarthi.design.PlateMono
import com.saarthi.design.SType
import com.saarthi.design.Saarthi
import com.saarthi.design.SaarthiButton
import com.saarthi.design.SaarthiField
import com.saarthi.design.bottomRule
import com.saarthi.design.brandGradient
import com.saarthi.design.card
import com.saarthi.design.rememberLoop
import com.saarthi.design.rise
import com.saarthi.design.stagger
import com.saarthi.driver.R
import com.saarthi.driver.data.IndianMobile

private fun nameReady(form: AuthForm) = form.firstName.trim().length >= 2 && form.lastName.isNotBlank()
private fun mobileReady(form: AuthForm) = IndianMobile.isValid(form.phone)
private fun licenceReady(form: AuthForm) = form.licence.trim().length >= 4

/** A licence typed in full, or none at all — "I'll do it later" leaves it blank. */
private fun licenceSettled(form: AuthForm) = form.licence.isBlank() || licenceReady(form)
private fun accountReady(form: AuthForm) = looksLikeEmail(form.email) && form.password.length >= MIN_PASSWORD
private fun codeReady(form: AuthForm) = form.joiningCode.isBlank() || form.joiningCode.trim().length >= 4

/** One registration step, chosen by [step]. */
@Composable
internal fun RegisterStep(
    step: AuthStep,
    form: AuthForm,
    error: String?,
    sendingCode: Boolean,
    onGo: (AuthStep, Boolean) -> Unit,
    onSignIn: () -> Unit,
    onCreate: () -> Unit,
) {
    val number = when (step) {
        AuthStep.NAME -> 1
        AuthStep.LICENCE -> 2
        AuthStep.ACCOUNT -> 3
        AuthStep.FLEET -> 4
        else -> REGISTER_STEPS
    }
    val back = { onGo(step.previous, false) }
    val label = stringResource(
        if (step == AuthStep.FLEET) R.string.register_step_optional else R.string.register_step,
        number,
        REGISTER_STEPS,
    )

    when (step) {
        AuthStep.NAME -> {
            val focus = rememberAutoFocus()
            val ready = nameReady(form) && mobileReady(form)
            val typing = rememberKeyboardOpen()
            AuthStepFrame(
                current = number, stepLabel = label,
                title = stringResource(R.string.register_name_title),
                // Makes room for every field above the keyboard: one hidden below it leaves Continue dim for no reason seen.
                lead = if (typing) null else stringResource(R.string.register_name_lead),
                onBack = back,
                footer = {
                    ContinueButton(ready) { onGo(AuthStep.LICENCE, true) }
                    if (!typing) {
                        OtherDoor(
                            stringResource(R.string.register_have_prompt),
                            stringResource(R.string.welcome_sign_in),
                            onSignIn,
                            Modifier.rise(stagger(6)),
                        )
                    }
                },
            ) {
                Column(
                    Modifier
                        .padding(top = 20.dp)
                        .rise(stagger(4)),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    val words = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Next)
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        SaarthiField(
                            value = form.firstName,
                            onValueChange = { form.firstName = it },
                            label = stringResource(R.string.field_first_name),
                            valid = form.firstName.trim().length >= 2,
                            focus = focus,
                            keyboardOptions = words,
                            modifier = Modifier.weight(1f),
                        )
                        SaarthiField(
                            value = form.lastName,
                            onValueChange = { form.lastName = it },
                            label = stringResource(R.string.field_last_name),
                            valid = form.lastName.isNotBlank(),
                            keyboardOptions = words,
                            modifier = Modifier.weight(1f),
                        )
                    }
                    MobileField(form) { if (ready) onGo(AuthStep.LICENCE, true) }
                }
            }
        }

        AuthStep.LICENCE -> {
            val focus = rememberAutoFocus()
            AuthStepFrame(
                current = number, stepLabel = label,
                title = stringResource(R.string.register_licence_title),
                lead = stringResource(R.string.register_licence_lead),
                onBack = back,
                footer = {
                    ContinueButton(licenceReady(form), delay = 6) { onGo(AuthStep.ACCOUNT, true) }
                    // Not every driver has the card in their pocket at sign-up.
                    // They add it later from Profile; the fleet sees it as not
                    // added until then.
                    LinkButton(
                        stringResource(R.string.licence_later),
                        {
                            form.licence = ""
                            onGo(AuthStep.ACCOUNT, true)
                        },
                        Modifier
                            .align(Alignment.CenterHorizontally)
                            .padding(top = 6.dp)
                            .rise(stagger(6)),
                        color = Saarthi.colors.muted,
                        weight = FontWeight.Medium,
                    )
                },
            ) {
                LicenceCard(form.licence, Modifier.padding(top = 22.dp).rise(stagger(4)))
                LicenceField(
                    value = form.licence,
                    onValueChange = { form.licence = it },
                    onDone = { if (licenceReady(form)) onGo(AuthStep.ACCOUNT, true) },
                    focus = focus,
                    modifier = Modifier
                        .padding(top = 20.dp)
                        .rise(stagger(5)),
                )
            }
        }

        AuthStep.ACCOUNT -> {
            val focus = rememberAutoFocus()
            AuthStepFrame(
                current = number, stepLabel = label,
                title = stringResource(R.string.register_account_title),
                lead = stringResource(R.string.register_account_lead),
                onBack = back,
                footer = { ContinueButton(accountReady(form)) { onGo(AuthStep.FLEET, true) } },
            ) {
                Column(
                    Modifier
                        .padding(top = 24.dp)
                        .rise(stagger(4)),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    SaarthiField(
                        value = form.email,
                        onValueChange = { form.email = it },
                        label = stringResource(R.string.field_email),
                        leading = Lucide.atSign,
                        focus = focus,
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Email,
                            autoCorrectEnabled = false,
                            imeAction = ImeAction.Next,
                        ),
                    )
                    PasswordField(
                        value = form.password,
                        onValueChange = { form.password = it },
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Password,
                            imeAction = ImeAction.Done,
                        ),
                        keyboardActions = KeyboardActions(onDone = {
                            if (accountReady(form)) onGo(AuthStep.FLEET, true)
                        }),
                    )
                    StrengthMeter(form.password)
                }
            }
        }

        AuthStep.FLEET -> {
            val c = Saarthi.colors
            AuthStepFrame(
                current = number, stepLabel = label,
                title = stringResource(R.string.register_fleet_title),
                lead = stringResource(R.string.register_fleet_lead),
                onBack = back,
                footer = {
                    ContinueButton(codeReady(form), delay = 5) { onGo(AuthStep.REVIEW, true) }
                    LinkButton(
                        stringResource(R.string.action_skip),
                        {
                            form.joiningCode = ""
                            onGo(AuthStep.REVIEW, true)
                        },
                        Modifier
                            .align(Alignment.CenterHorizontally)
                            .padding(top = 6.dp)
                            .rise(stagger(6)),
                        color = c.muted,
                        weight = FontWeight.Medium,
                    )
                },
            ) {
                JoiningCodeField(
                    value = form.joiningCode,
                    onValueChange = { form.joiningCode = it },
                    modifier = Modifier
                        .padding(top = 24.dp)
                        .rise(stagger(4)),
                )
                InfoNote(
                    stringResource(R.string.register_fleet_note),
                    Modifier
                        .padding(top = 16.dp)
                        .rise(stagger(5)),
                )
            }
        }

        else -> ReviewStep(form, error, sendingCode, label, back, onGo, onCreate)
    }
}

/** The mobile number: why it is asked for, until ten digits that cannot be one say what is wrong instead. */
@Composable
private fun MobileField(form: AuthForm, onDone: () -> Unit) {
    val valid = mobileReady(form)
    val wrong = form.phone.length == 10 && !valid
    SaarthiField(
        value = form.phone,
        onValueChange = { form.phone = IndianMobile.digits(it) },
        label = stringResource(R.string.field_mobile),
        supporting = stringResource(if (wrong) R.string.mobile_rule else R.string.register_mobile_lead),
        error = wrong,
        valid = valid,
        textStyle = SType.field.copy(letterSpacing = 0.04.em),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions(onDone = { onDone() }),
        prefix = { MobilePrefix() },
    )
}

/** The design's step button: "Continue →". */
@Composable
private fun ContinueButton(enabled: Boolean, delay: Int = 5, onClick: () -> Unit) {
    SaarthiButton(
        stringResource(R.string.action_continue),
        onClick,
        Modifier.rise(stagger(delay)),
        enabled = enabled,
        trailing = Lucide.arrowRight,
    )
}

/** The joining code, in monospace with a key icon — used here and in the join sheet. */
@Composable
internal fun JoiningCodeField(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    onDone: () -> Unit = {},
) {
    val c = Saarthi.colors
    SaarthiField(
        value = value,
        onValueChange = { onValueChange(it.uppercase().take(32)) },
        label = stringResource(R.string.field_joining_code),
        placeholder = "SR-7K4M2Q",
        textStyle = SType.mono(19.sp, FontWeight.SemiBold, 0.1.em),
        keyboardOptions = KeyboardOptions(
            capitalization = KeyboardCapitalization.Characters,
            autoCorrectEnabled = false,
            imeAction = ImeAction.Done,
        ),
        keyboardActions = KeyboardActions(onDone = { onDone() }),
        prefix = {
            LineIcon(
                Lucide.key,
                size = 20.dp,
                color = c.primary,
                fill = Lucide.keyDot,
                modifier = Modifier.padding(start = 8.dp),
            )
        },
        modifier = modifier,
    )
}

/** A sunken grey note with an info icon — "No code yet? Skip this". */
/** The licence number field: monospaced, capitals, and no autocorrect. */
@Composable
internal fun LicenceField(
    value: String,
    onValueChange: (String) -> Unit,
    onDone: () -> Unit,
    modifier: Modifier = Modifier,
    focus: FocusRequester? = null,
) {
    SaarthiField(
        value = value,
        onValueChange = { onValueChange(it.uppercase()) },
        label = stringResource(R.string.field_licence),
        supporting = stringResource(R.string.licence_hint),
        focus = focus,
        textStyle = SType.mono(17.sp, FontWeight.SemiBold, 0.06.em),
        // A licence number is not a word, and a keyboard that corrects one
        // stops a driver working.
        keyboardOptions = KeyboardOptions(
            capitalization = KeyboardCapitalization.Characters,
            autoCorrectEnabled = false,
            imeAction = ImeAction.Done,
        ),
        keyboardActions = KeyboardActions(onDone = { onDone() }),
        modifier = modifier,
    )
}

@Composable
internal fun InfoNote(text: String, modifier: Modifier = Modifier) {
    val c = Saarthi.colors
    Row(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(c.sunken)
            .padding(14.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        LineIcon(Lucide.info, size = 18.dp, color = c.muted, modifier = Modifier.padding(top = 2.dp))
        Text(text, style = SType.small, color = c.muted)
    }
}

/**
 * A drawn driving licence with the number picked out, so a driver knows which
 * line of the card they are being asked to copy.
 */
@Composable
internal fun LicenceCard(typed: String, modifier: Modifier = Modifier) {
    val pulse by rememberLoop(900, Ease.standard, reverse = true, rest = 0f, label = "licence-highlight")
    val shape = RoundedCornerShape(22.dp)
    Column(
        modifier
            .fillMaxWidth()
            .shadow(16.dp, shape, spotColor = Color.Black, ambientColor = Color.Transparent)
            .brandGradient(shape)
            .padding(18.dp),
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Eyebrow(stringResource(R.string.licence_card_label), Modifier.weight(1f), color = Color.White.copy(alpha = 0.75f))
            Box(
                Modifier
                    .size(width = 30.dp, height = 22.dp)
                    .clip(RoundedCornerShape(5.dp))
                    .background(Brush.linearGradient(listOf(Color(0xFFF7D57A), Color(0xFFC9A23F)))),
            )
        }
        Row(Modifier.padding(top = 14.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            Box(
                Modifier
                    .size(width = 58.dp, height = 70.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(Color.White.copy(alpha = 0.16f)),
                contentAlignment = Alignment.Center,
            ) {
                LineIcon(Lucide.person, size = 28.dp, color = Color.White.copy(alpha = 0.8f), stroke = 1.8f)
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(
                    Modifier
                        .fillMaxWidth(0.72f)
                        .height(8.dp)
                        .clip(RoundedCornerShape(4.dp))
                        .background(Color.White.copy(alpha = 0.32f)),
                )
                Box(
                    Modifier
                        .fillMaxWidth(0.48f)
                        .height(8.dp)
                        .clip(RoundedCornerShape(4.dp))
                        .background(Color.White.copy(alpha = 0.22f)),
                )
                Text(
                    typed.ifBlank { "UP32 20190012345" },
                    style = SType.mono(14.sp, FontWeight.SemiBold, 0.04.em),
                    color = Color.White,
                    maxLines = 1,
                    modifier = Modifier
                        .padding(top = 6.dp)
                        .drawBehind {
                            val grow = (2f + 3f * pulse).dp.toPx()
                            drawRoundRect(
                                Brand.saffron.copy(alpha = 1f - 0.65f * pulse),
                                topLeft = Offset(-grow, -grow),
                                size = Size(size.width + grow * 2, size.height + grow * 2),
                                cornerRadius = CornerRadius(8.dp.toPx() + grow),
                            )
                            drawRoundRect(
                                Brand.nightDeep,
                                cornerRadius = CornerRadius(8.dp.toPx()),
                            )
                        }
                        .padding(horizontal = 9.dp, vertical = 6.dp),
                )
            }
        }
    }
}

/**
 * How good the password is, as the design draws it: four bars and a sentence.
 *
 * Only the length is a rule — the server's ten characters. The other bars
 * reward what makes a password harder to guess, and never block anything.
 */
@Composable
private fun StrengthMeter(password: String) {
    val c = Saarthi.colors
    val long = password.length >= MIN_PASSWORD
    val score = listOf(
        long,
        password.any(Char::isDigit) || password.any { !it.isLetterOrDigit() },
        password.any(Char::isUpperCase) && password.any(Char::isLowerCase),
        password.length >= 14,
    ).count { it }
    val fill = if (long) c.success else c.warning
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            repeat(4) { index ->
                Box(
                    Modifier
                        .weight(1f)
                        .height(5.dp)
                        .clip(CircleShape)
                        .background(if (password.isNotEmpty() && index < score) fill else c.track),
                )
            }
        }
        Row(Modifier.fillMaxWidth()) {
            Text(
                stringResource(if (long) R.string.password_good else R.string.password_short),
                style = SType.smallStrong,
                color = if (long) c.success else if (password.isEmpty()) c.subtle else c.warning,
                modifier = Modifier.weight(1f),
            )
            Text(
                stringResource(R.string.password_rule, MIN_PASSWORD, password.length),
                style = SType.small,
                color = c.subtle,
            )
        }
    }
}

/** Step 6: every answer on one card, each with a way back to change it. */
@Composable
private fun ReviewStep(
    form: AuthForm,
    error: String?,
    sendingCode: Boolean,
    stepLabel: String,
    onBack: () -> Unit,
    onGo: (AuthStep, Boolean) -> Unit,
    onCreate: () -> Unit,
) {
    val c = Saarthi.colors
    val mono = SType.rowTitle.copy(fontFamily = PlateMono, fontWeight = FontWeight.Medium)
    val rows = listOf(
        Triple(stringResource(R.string.review_name), "${form.firstName.trim()} ${form.lastName.trim()}", AuthStep.NAME),
        Triple(stringResource(R.string.field_mobile), "+91 ${form.phone.take(5)} ${form.phone.drop(5)}", AuthStep.NAME),
        Triple(
            stringResource(R.string.field_licence),
            form.licence.trim().ifBlank { stringResource(R.string.review_licence_later) },
            AuthStep.LICENCE,
        ),
        Triple(stringResource(R.string.field_email), form.email.trim(), AuthStep.ACCOUNT),
        Triple(
            stringResource(R.string.field_joining_code),
            form.joiningCode.trim().ifBlank { stringResource(R.string.review_no_code) },
            AuthStep.FLEET,
        ),
    )
    val ready = nameReady(form) && mobileReady(form) && licenceSettled(form) && accountReady(form) && codeReady(form)
    AuthStepFrame(
        current = REGISTER_STEPS, stepLabel = stepLabel,
        title = stringResource(R.string.review_title),
        onBack = onBack,
        footer = {
            SaarthiButton(
                stringResource(R.string.review_create),
                onCreate,
                Modifier.rise(stagger(5)),
                tone = ButtonTone.BRAND,
                enabled = ready,
                busy = sendingCode,
                busyText = stringResource(R.string.review_sending_code),
            )
        },
    ) {
        Column(
            Modifier
                .padding(top = 18.dp)
                .rise(stagger(3))
                .card(),
        ) {
            rows.forEachIndexed { index, (label, value, target) ->
                val monospaced = (target == AuthStep.LICENCE && form.licence.isNotBlank()) ||
                    (target == AuthStep.FLEET && form.joiningCode.isNotBlank())
                Row(
                    Modifier
                        .fillMaxWidth()
                        .defaultMinSize(minHeight = 60.dp)
                        .bottomRule(c.border, show = index < rows.lastIndex)
                        .padding(start = 16.dp, end = 8.dp, top = 8.dp, bottom = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(label, style = SType.caption, color = c.muted)
                        Text(value, style = if (monospaced) mono else SType.rowTitle, color = c.fg)
                    }
                    LinkButton(stringResource(R.string.action_edit), { onGo(target, false) }, style = SType.body)
                }
            }
        }
        Text(
            stringResource(R.string.review_terms),
            style = SType.small,
            color = c.subtle,
            modifier = Modifier
                .padding(start = 4.dp, end = 4.dp, top = 16.dp)
                .rise(stagger(4)),
        )
        AuthError(error)
    }
}
