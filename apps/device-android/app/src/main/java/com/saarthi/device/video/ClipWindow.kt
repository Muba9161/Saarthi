package com.saarthi.device.video

import java.io.File

/**
 * One finished piece of the road camera's rolling recording.
 *
 * Times are the phone's wall clock in milliseconds, the same clock its telemetry
 * frames are stamped with, so an event's `occurredAt` from Saarthi lands on the
 * footage it describes.
 */
data class RoadSegment(
    val file: File,
    val startedAt: Long,
    val endedAt: Long,
    val rotationDegrees: Int,
)

/** Which pieces of the recording a clip of `[from, to]` is cut from. */
object ClipWindow {

    /**
     * The finished segments overlapping the window, oldest first, or empty when
     * the recording does not cover all of it.
     *
     * All or nothing, because a clip silently missing its first seconds would
     * show the moment after a hard brake and not the reason for it. A gap between
     * segments (the camera handed over to live view, say) also counts as not
     * covered.
     */
    fun select(segments: List<RoadSegment>, from: Long, to: Long): List<RoadSegment> {
        if (to <= from) return emptyList()
        val overlapping = segments
            .filter { it.endedAt > from && it.startedAt < to }
            .sortedBy { it.startedAt }
        if (overlapping.isEmpty()) return emptyList()
        if (overlapping.first().startedAt > from + EDGE_TOLERANCE_MS) return emptyList()
        if (overlapping.last().endedAt < to - EDGE_TOLERANCE_MS) return emptyList()
        val continuous = overlapping.zipWithNext().all { (a, b) -> b.startedAt - a.endedAt <= GAP_TOLERANCE_MS }
        return if (continuous) overlapping else emptyList()
    }

    /**
     * Allowed slack at the window's ends: a segment is closed on the encoder's
     * schedule, and a second short of the asked-for window is still the clip.
     */
    const val EDGE_TOLERANCE_MS = 1_000L

    /** The pause between one file closing and the next opening, which is real but brief. */
    const val GAP_TOLERANCE_MS = 1_500L
}
