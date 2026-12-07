package com.saarthi.core.network

import kotlinx.serialization.Serializable

/*
 * The signed-on driver's own score, badges and disputes, as the device gateway
 * returns them on the driver's own phone (`GET /terminal/score`).
 */

@Serializable
data class DriverScoreViewDto(
    val score: ScoreDetailDto,
    val achievements: List<AchievementDto> = emptyList(),
)

@Serializable
data class ScoreDetailDto(
    val overall: Int,
    val band: String,
    val categories: Map<String, Int> = emptyMap(),
    val recommendations: List<String> = emptyList(),
    val recentEvents: List<ScoreEventDto> = emptyList(),
    val streak: StreakDto,
)

@Serializable
data class ScoreEventDto(
    val id: String,
    val eventType: String,
    val category: String,
    val points: Int,
    val reason: String,
    val createdAt: String,
    val disputable: Boolean = false,
    val dispute: ScoreDisputeDto? = null,
)

@Serializable
data class ScoreDisputeDto(
    val id: String,
    /** PENDING, ACCEPTED or REJECTED. */
    val status: String,
    val reason: String,
    val decisionNote: String? = null,
    val createdAt: String,
    val decidedAt: String? = null,
)

@Serializable
data class StreakDto(
    val current: Int,
    /** Every milestone on the road, ascending. */
    val milestones: List<Int> = emptyList(),
    val reached: List<Int> = emptyList(),
    val next: Int? = null,
    val progressToNext: Double = 0.0,
)

@Serializable
data class AchievementDto(
    val code: String,
    val earned: Boolean,
    val progress: Double,
    val earnedAt: String? = null,
    val name: String,
    val description: String = "",
    val criteria: String = "",
    /** BRONZE, SILVER or GOLD. */
    val tier: String = "BRONZE",
)

@Serializable
data class RaiseDisputeRequest(val scoreEventId: String, val reason: String)
