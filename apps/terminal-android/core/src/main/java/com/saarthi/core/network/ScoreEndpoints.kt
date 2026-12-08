package com.saarthi.core.network

/*
 * The driver's score, badges and disputes. Kept beside [SaarthiApi], as the
 * shift endpoints are, so the client's transport stays one readable file.
 */

private const val TERMINAL = "/api/v1/device-gateway/terminal"

/** The whole score view. Refused with 403 on a shared terminal, by design. */
suspend fun SaarthiApi.driverScore(): DriverScoreViewDto =
    get("$TERMINAL/score", DriverScoreViewDto.serializer())

suspend fun SaarthiApi.raiseScoreDispute(scoreEventId: String, reason: String): ScoreDisputeDto =
    post(
        "$TERMINAL/score/disputes",
        RaiseDisputeRequest(scoreEventId, reason),
        RaiseDisputeRequest.serializer(),
        ScoreDisputeDto.serializer(),
    )
