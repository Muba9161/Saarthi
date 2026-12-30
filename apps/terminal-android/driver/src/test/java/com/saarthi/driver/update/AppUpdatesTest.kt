package com.saarthi.driver.update

import com.saarthi.driver.update.AppUpdates.Companion.AWAY_MS
import com.saarthi.driver.update.AppUpdates.Companion.mayReplaceItself
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** When Vahak may close itself to put a new build in, with nobody asked. */
class AppUpdatesTest {

    private fun may(
        sdk: Int = 34,
        allowed: Boolean = true,
        open: Boolean = false,
        awayMs: Long? = null,
        reporting: Boolean = false,
        screenOn: Boolean = false,
    ) = mayReplaceItself(sdk, allowed, open, awayMs, reporting, screenOn)

    @Test
    fun `an app nobody has opened may update`() = assertTrue(may())

    @Test
    fun `an app put away long enough may update`() = assertTrue(may(awayMs = AWAY_MS))

    @Test
    fun `an app just put away waits, its person may be taking a photo`() = assertFalse(may(awayMs = AWAY_MS - 1))

    @Test
    fun `an open app is never closed`() = assertFalse(may(open = true))

    @Test
    fun `a trip or a ride being recorded is never cut short`() = assertFalse(may(reporting = true))

    @Test
    fun `nothing pops up over whatever is on the screen`() = assertFalse(may(screenOn = true))

    @Test
    fun `until installing is allowed in Android's settings the person has to tap`() = assertFalse(may(allowed = false))

    @Test
    fun `before Android 12 the person has to agree`() = assertFalse(may(sdk = 30))
}
