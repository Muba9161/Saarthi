package com.saarthi.device.video

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class ClipWindowTest {

    private fun segment(start: Long, end: Long) = RoadSegment(File("road-$start.mp4"), start, end, 90)

    /** Six back-to-back ten-second files from t=0 to t=60 s. */
    private val rolling = (0 until 6).map { segment(it * 10_000L, (it + 1) * 10_000L) }

    @Test
    fun `takes every file the window touches, oldest first`() {
        val picked = ClipWindow.select(rolling.shuffled(), from = 15_000, to = 35_000)
        assertEquals(listOf(10_000L, 20_000L, 30_000L), picked.map { it.startedAt })
    }

    @Test
    fun `a window inside one file needs only that file`() {
        assertEquals(listOf(20_000L), ClipWindow.select(rolling, 21_000, 29_000).map { it.startedAt })
    }

    @Test
    fun `refuses a window that starts before the recording does`() {
        assertTrue(ClipWindow.select(rolling.drop(2), from = 15_000, to = 35_000).isEmpty())
    }

    @Test
    fun `refuses a window that ends after the last finished file`() {
        assertTrue(ClipWindow.select(rolling.take(3), from = 15_000, to = 35_000).isEmpty())
    }

    @Test
    fun `allows the brief pause at a seam but not a hand-over to live view`() {
        val seam = listOf(segment(0, 10_000), segment(10_800, 20_000))
        assertEquals(2, ClipWindow.select(seam, 5_000, 15_000).size)

        val handedOver = listOf(segment(0, 10_000), segment(14_000, 24_000))
        assertTrue(ClipWindow.select(handedOver, 5_000, 20_000).isEmpty())
    }

    @Test
    fun `tolerates a file that closed a moment short of the window`() {
        val short = listOf(segment(0, 9_400))
        assertEquals(1, ClipWindow.select(short, 500, 10_000).size)
    }

    @Test
    fun `an empty or backwards window selects nothing`() {
        assertTrue(ClipWindow.select(rolling, 20_000, 20_000).isEmpty())
        assertTrue(ClipWindow.select(emptyList(), 0, 10_000).isEmpty())
    }
}
