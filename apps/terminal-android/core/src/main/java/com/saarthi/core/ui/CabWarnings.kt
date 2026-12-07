package com.saarthi.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import com.saarthi.core.voice.DriverWarningVoice
import com.saarthi.core.voice.VoiceAssistant

/**
 * Say the server's cab warnings aloud while a cockpit is on screen.
 *
 * Shared by both cockpits, the driver app's and the fitted terminal's, so the
 * wording, the staleness rule and the repeat rule are the same in every cab.
 * Spoken whether or not turn instructions are muted: that switch is for
 * navigation, and a warning is not navigation.
 */
@Composable
fun SpeakDriverWarnings(viewModel: TerminalViewModel, engine: VoiceAssistant) {
    val context = LocalContext.current
    val voice = remember { DriverWarningVoice() }
    LaunchedEffect(viewModel, engine) {
        viewModel.warnings.collect { warning ->
            voice.sentenceFor(context, warning)?.let(engine::speakWarning)
        }
    }
}
