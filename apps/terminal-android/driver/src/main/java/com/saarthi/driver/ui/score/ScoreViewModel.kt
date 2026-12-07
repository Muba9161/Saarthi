package com.saarthi.driver.ui.score

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.saarthi.core.data.ScoreRepository
import com.saarthi.core.network.DriverScoreViewDto
import com.saarthi.core.util.DebugLog
import com.saarthi.driver.SaarthiDriverApp
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * The driver's own score, streak and badges, and the disputes they raise.
 *
 * Fetched when the score is opened rather than kept fresh in the background:
 * it only changes when a trip ends or a manager decides a dispute, and a phone
 * on a shift has better uses for its signal.
 */
class ScoreViewModel(application: Application) : AndroidViewModel(application) {

    private val scores = ScoreRepository((application as SaarthiDriverApp).repository)

    data class Ui(
        val view: DriverScoreViewDto? = null,
        val loading: Boolean = false,
        /** The last fetch failed; what is shown, if anything, is the one before it. */
        val failed: Boolean = false,
    )

    private val _ui = MutableStateFlow(Ui())
    val ui: StateFlow<Ui> = _ui.asStateFlow()

    fun refresh() {
        if (_ui.value.loading) return
        _ui.update { it.copy(loading = true, failed = false) }
        viewModelScope.launch {
            scores.score()
                .onSuccess { view -> _ui.update { it.copy(view = view, loading = false) } }
                .onFailure { problem ->
                    DebugLog.warn("score", "Could not fetch the score: ${problem.message}")
                    _ui.update { it.copy(loading = false, failed = true) }
                }
        }
    }

    /**
     * `onDone(null)` once the fleet has it, or the server's reason otherwise, so
     * the sheet keeps what the driver typed when the dispute did not go through.
     */
    fun dispute(scoreEventId: String, reason: String, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            scores.dispute(scoreEventId, reason.trim())
                .onSuccess {
                    onDone(null)
                    refresh()
                }
                .onFailure { problem -> onDone(problem.message.orEmpty()) }
        }
    }
}
