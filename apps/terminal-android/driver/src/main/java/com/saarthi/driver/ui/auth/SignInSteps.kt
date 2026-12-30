package com.saarthi.driver.ui.auth

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.focus.FocusRequester

/**
 * The server's floor for a new password, so a refusal never arrives after typing.
 *
 * Ten, as `passwordSchema` says. Signing in asks for nothing of the kind: an
 * account from before the rule still opens with the password it has.
 */
internal const val MIN_PASSWORD = 10

/** Loose, deliberately: the server decides what an email is; this only stops an empty send. */
internal fun looksLikeEmail(value: String): Boolean {
    val trimmed = value.trim()
    val at = trimmed.indexOf('@')
    return at > 0 && trimmed.indexOf('.', at) > at + 1 && !trimmed.endsWith('.')
}

/** Put the cursor in a step's field as it arrives, so the keyboard is already up. */
@Composable
internal fun rememberAutoFocus(): FocusRequester {
    val requester = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { requester.requestFocus() } }
    return requester
}
