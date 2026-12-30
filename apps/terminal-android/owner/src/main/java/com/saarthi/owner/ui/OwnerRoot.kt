package com.saarthi.owner.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.key
import androidx.compose.runtime.rememberCoroutineScope
import com.saarthi.owner.OwnerApp
import com.saarthi.owner.data.AccountType
import com.saarthi.owner.data.SessionStore
import com.saarthi.owner.push.Push
import com.saarthi.owner.ui.account.NotForThisAppScreen
import com.saarthi.owner.ui.account.PausedScreen
import com.saarthi.owner.ui.common.RemoteImages
import com.saarthi.owner.ui.shell.HomeShell
import kotlinx.coroutines.launch

/**
 * The owner's side of Vahak: inside an account.
 *
 * Which screen shows is derived from the session, never from history. The splash
 * and signing in belong to the app around it, which shows this only while
 * [account] is signed in.
 */
@Composable
fun OwnerRoot(app: OwnerApp, account: SessionStore.Account) {
    val scope = rememberCoroutineScope()

    // Pictures held in memory belong to whoever fetched them, never to the next person.
    LaunchedEffect(account.userId) { RemoteImages.clear() }

    val signOut: () -> Unit = {
        scope.launch {
            // While still signed in: this phone stops getting the pushes first.
            Push.unregister(app.api)
            app.api.signOut()
        }
    }

    when {
        account.paused -> PausedScreen(
            account = account,
            api = app.api,
            onCheckAgain = { runCatching { app.api.restore() } },
            onSignOut = signOut,
        )
        account.accountType == AccountType.DRIVER_ONLY || account.accountType == AccountType.UNSUPPORTED ->
            NotForThisAppScreen(account = account, api = app.api, onSignOut = signOut)
        // A different business is a different app: nothing of the last one carries over.
        else -> key(account.userId, account.organizationId) {
            HomeShell(app = app, account = account, onSignOut = signOut)
        }
    }
}
