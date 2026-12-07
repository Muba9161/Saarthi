package com.saarthi.core.data

import com.saarthi.core.network.DriverScoreViewDto
import com.saarthi.core.network.ScoreDisputeDto
import com.saarthi.core.network.driverScore
import com.saarthi.core.network.raiseScoreDispute

/**
 * The driver's score and badges, over the terminal's own connection.
 *
 * Through [TerminalRepository.runCatchingApi] like every other request, so the
 * connection badge and the error banner hear about these calls too.
 */
class ScoreRepository(private val repository: TerminalRepository) {

    suspend fun score(): Result<DriverScoreViewDto> =
        repository.runCatchingApi { repository.api.driverScore() }

    suspend fun dispute(scoreEventId: String, reason: String): Result<ScoreDisputeDto> =
        repository.runCatchingApi { repository.api.raiseScoreDispute(scoreEventId, reason) }
}
