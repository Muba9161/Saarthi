package com.saarthi.owner.ui.festive

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.saarthi.design.InfoRow
import com.saarthi.design.Lucide
import com.saarthi.design.NoticeTone
import com.saarthi.design.SaarthiSwitch
import com.saarthi.owner.R
import com.saarthi.owner.festive.FestiveStore
import com.saarthi.owner.ui.common.RevealedNotice
import com.saarthi.owner.ui.common.readable
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/**
 * Festive looks: the garland, the greeting and their colours on festival days,
 * or none of it anywhere in the app.
 *
 * Saved to the account, so the web and the other apps follow the same choice;
 * the switch shows the new position while that is saved and goes back, with
 * the reason, if it could not be.
 */
@Composable
fun FestiveLooksRow(festive: FestiveStore, modifier: Modifier = Modifier) {
    val scope = rememberCoroutineScope()
    val wanted by festive.wanted.collectAsStateWithLifecycle()
    // The position asked for, held until the saved choice reaches `wanted`, so the switch never flickers back.
    var saving by remember { mutableStateOf<Boolean?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    val label = stringResource(R.string.people_account_festive_looks)
    LaunchedEffect(wanted) { if (saving == wanted) saving = null }

    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        InfoRow(
            Lucide.sparkles,
            label,
            stringResource(R.string.people_account_festive_looks_detail),
            divider = true,
            control = {
                SaarthiSwitch(
                    checked = saving ?: wanted,
                    enabled = saving == null,
                    label = label,
                    onCheckedChange = { on ->
                        saving = on
                        error = null
                        scope.launch {
                            try {
                                festive.setLooks(on)
                            } catch (failure: CancellationException) {
                                saving = null
                                throw failure
                            } catch (failure: Exception) {
                                error = failure.readable()
                                saving = null
                            }
                        }
                    },
                )
            },
        )
        error?.let { RevealedNotice(it, NoticeTone.DANGER) }
    }
}
