package com.saarthi.driver.update

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import com.saarthi.driver.DriverApp
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/**
 * Vahak bringing itself up to date while nobody is using it.
 *
 * A few times a day, on Wi-Fi and with charge to spare, whether or not the app
 * was opened. What it may do then is [AppUpdates.updateByItself]'s to decide.
 */
class AutoUpdateJob : JobService() {

    private var work: Job? = null

    override fun onStartJob(params: JobParameters): Boolean {
        val driver = DriverApp.from(this)
        work = driver.scope.launch {
            driver.updates.updateByItself()
            jobFinished(params, false)
        }
        return true
    }

    /** Wi-Fi went, or Android needs the time back. The next pass carries on. */
    override fun onStopJob(params: JobParameters): Boolean {
        work?.cancel()
        return false
    }

    companion object {
        internal const val JOB_ID = 7_302
        private const val EVERY_MS = 4 * 60 * 60 * 1000L

        /** Kept across restarts of the phone and updates of the app; asking again while it stands changes nothing. */
        fun schedule(context: Context) {
            val scheduler = context.getSystemService(JobScheduler::class.java)
            if (scheduler.getPendingJob(JOB_ID) != null) return
            scheduler.schedule(
                JobInfo.Builder(JOB_ID, ComponentName(context, AutoUpdateJob::class.java))
                    .setPeriodic(EVERY_MS)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_UNMETERED)
                    .setRequiresBatteryNotLow(true)
                    .setPersisted(true)
                    .build(),
            )
        }
    }
}
