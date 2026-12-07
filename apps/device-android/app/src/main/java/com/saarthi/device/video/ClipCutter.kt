package com.saarthi.device.video

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import java.io.File
import java.nio.ByteBuffer

/**
 * Cut `[from, to]` out of the rolling recording into one MP4.
 *
 * No re-encoding: samples are copied as they are, which takes a fraction of a
 * second and no battery to speak of. The cost is that a clip starts on the key
 * frame at or before `from`, so it may open a second or two early, never late.
 */
object ClipCutter {

    /** The clip's length in milliseconds, or null when nothing could be written. */
    fun cut(segments: List<RoadSegment>, from: Long, to: Long, output: File): Long? {
        if (segments.isEmpty()) return null
        output.delete()
        val muxer = MediaMuxer(output.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
        muxer.setOrientationHint(segments.first().rotationDegrees)

        val buffer = ByteBuffer.allocate(MAX_SAMPLE_BYTES)
        val info = MediaCodec.BufferInfo()
        var track = -1
        var originUs = -1L
        var lastUs = -1L

        try {
            for ((index, segment) in segments.withIndex()) {
                val extractor = MediaExtractor()
                try {
                    extractor.setDataSource(segment.file.absolutePath)
                    val source = videoTrack(extractor) ?: continue
                    extractor.selectTrack(source)
                    if (track < 0) {
                        track = muxer.addTrack(extractor.getTrackFormat(source))
                        muxer.start()
                    }

                    // The first segment is entered at the key frame before the window opens.
                    if (index == 0) {
                        val offsetUs = (from - segment.startedAt).coerceAtLeast(0) * 1_000
                        extractor.seekTo(offsetUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
                    }
                    val segmentUs = segment.startedAt * 1_000
                    val endUs = to * 1_000

                    while (true) {
                        val size = extractor.readSampleData(buffer, 0)
                        if (size < 0) break
                        val wallUs = segmentUs + extractor.sampleTime
                        if (wallUs > endUs) break
                        if (originUs < 0) originUs = wallUs
                        // Strictly increasing, which a muxer insists on, across the
                        // seam between two files from the same encoder.
                        val ptsUs = (wallUs - originUs).coerceAtLeast(lastUs + 1)
                        info.set(0, size, ptsUs, syncFlag(extractor.sampleFlags))
                        muxer.writeSampleData(track, buffer, info)
                        lastUs = ptsUs
                        extractor.advance()
                    }
                } finally {
                    extractor.release()
                }
            }
        } finally {
            runCatching { if (track >= 0) muxer.stop() }
            muxer.release()
        }

        if (track < 0 || lastUs <= 0) {
            output.delete()
            return null
        }
        return lastUs / 1_000
    }

    private fun videoTrack(extractor: MediaExtractor): Int? =
        (0 until extractor.trackCount).firstOrNull { index ->
            extractor.getTrackFormat(index).getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true
        }

    private fun syncFlag(sampleFlags: Int): Int =
        if (sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0

    /** Comfortably above a 720p key frame at the recorder's bitrate. */
    private const val MAX_SAMPLE_BYTES = 2 * 1024 * 1024
}
