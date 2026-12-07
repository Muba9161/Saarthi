package com.saarthi.device.video

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.display.DisplayManager
import android.media.MediaRecorder
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.util.Size
import android.view.Display
import android.view.Surface
import androidx.core.content.ContextCompat
import com.saarthi.device.util.DebugLog
import java.io.File

/**
 * The road camera's rolling recording: the last few minutes, always, and nothing
 * older.
 *
 * It exists so a harsh brake can be shown, not just reported. When Saarthi asks
 * for the seconds around one, they are already on the phone and only need
 * cutting out (see [ClipCutter]); there is no waiting for the camera to start.
 *
 * ## What it records, and what it does not
 *
 * The rear lens only, which on a dash-mounted phone faces the road. No audio:
 * a microphone left open in a cab all day would record the driver's calls and
 * conversations, and a safety clip needs none of that. Nothing leaves the phone
 * unless Saarthi asks for a particular moment, and anything older than
 * [RETAIN_MS] is deleted as the recording rolls on.
 *
 * ## How
 *
 * Camera2 into a MediaRecorder, split into files of about ten seconds each with
 * `setNextOutputFile`, so one file closes as the next opens and the recording
 * has no gap at the seams. Files are split by size because that is the only
 * limit MediaRecorder hands over seamlessly; at a fixed bitrate it comes to
 * roughly the same length each time, and each file's real start is recorded.
 *
 * Live view needs the same lens, so the recorder steps aside while it runs (the
 * service calls [stop] and [start]) and a clip asked for in that time is
 * reported as unavailable, honestly, rather than cut from footage that does not
 * exist.
 */
class RoadRecorder(context: Context) {

    private val appContext = context.applicationContext
    private val directory = File(appContext.noBackupFilesDir, "road-camera")
    private val lock = Any()

    private var thread: HandlerThread? = null
    private var handler: Handler? = null
    private var camera: CameraDevice? = null
    private var session: CameraCaptureSession? = null
    private var recorder: MediaRecorder? = null

    /** Finished files, oldest first. */
    private val finished = ArrayList<RoadSegment>()

    /** The file being written now and when it began. */
    private var currentFile: File? = null
    private var currentStartedAt = 0L
    private var nextFile: File? = null
    private var rotationDegrees = 0

    /** Clips being cut right now; while any are, nothing is deleted from under them. */
    private var pins = 0

    @Volatile
    var isRecording: Boolean = false
        private set

    /**
     * Start recording, if the camera can be had. Returns false, and leaves
     * nothing half open, when it cannot: no permission, no rear lens, or the
     * camera already taken by someone else.
     */
    @SuppressLint("MissingPermission")
    fun start(): Boolean = synchronized(lock) {
        if (isRecording || camera != null) return true
        if (ContextCompat.checkSelfPermission(appContext, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            DebugLog.add("ROAD CAMERA: no camera permission")
            return false
        }
        val manager = appContext.getSystemService(CameraManager::class.java) ?: return false
        val cameraId = rearCamera(manager) ?: run {
            DebugLog.add("ROAD CAMERA: no rear lens")
            return false
        }
        val characteristics = manager.getCameraCharacteristics(cameraId)
        val size = recordingSize(characteristics) ?: return false
        rotationDegrees = orientationHint(characteristics)

        directory.mkdirs()
        val worker = HandlerThread("road-recorder").also { it.start() }
        thread = worker
        handler = Handler(worker.looper)

        return runCatching {
            manager.openCamera(cameraId, cameraCallback(size), handler)
            true
        }.getOrElse {
            DebugLog.add("ROAD CAMERA: could not open (${it.message})")
            releaseLocked()
            false
        }
    }

    /** Stop recording and close the lens. The finished files stay until they age out. */
    fun stop(): Unit = synchronized(lock) {
        if (camera == null && recorder == null) return
        releaseLocked()
        DebugLog.add("ROAD CAMERA: stopped")
    }

    /**
     * The finished segments covering `[from, to]`, pinned so they survive until
     * [release] is called, or null when the recording does not cover it.
     */
    fun acquire(from: Long, to: Long): List<RoadSegment>? = synchronized(lock) {
        val selected = ClipWindow.select(finished.toList(), from, to)
        if (selected.isEmpty()) return null
        pins += 1
        selected
    }

    fun release() = synchronized(lock) {
        pins = (pins - 1).coerceAtLeast(0)
        if (pins == 0) pruneLocked(System.currentTimeMillis())
    }

    /** Whether everything up to `time` has been written to a finished file. */
    fun hasFinishedThrough(time: Long): Boolean = synchronized(lock) {
        (finished.lastOrNull()?.endedAt ?: 0L) >= time - ClipWindow.EDGE_TOLERANCE_MS
    }

    // -----------------------------------------------------------------------
    // Camera
    // -----------------------------------------------------------------------

    private fun cameraCallback(size: Size) = object : CameraDevice.StateCallback() {
        override fun onOpened(device: CameraDevice) {
            synchronized(lock) {
                camera = device
                runCatching { beginSession(device, size) }.onFailure {
                    DebugLog.add("ROAD CAMERA: could not start (${it.message})")
                    releaseLocked()
                }
            }
        }

        // Taken by another app, or by live view: let it go, the service starts it again.
        override fun onDisconnected(device: CameraDevice) = synchronized(lock) {
            DebugLog.add("ROAD CAMERA: lens taken by another client")
            releaseLocked()
        }

        override fun onError(device: CameraDevice, error: Int) = synchronized(lock) {
            DebugLog.add("ROAD CAMERA: camera error $error")
            releaseLocked()
        }
    }

    @Suppress("DEPRECATION") // The List<Surface> form is the one available back to API 26.
    private fun beginSession(device: CameraDevice, size: Size) {
        val first = newSegmentFile()
        val media = buildRecorder(size, first)
        recorder = media
        currentFile = first
        val surface = media.surface

        device.createCaptureSession(
            listOf(surface),
            object : CameraCaptureSession.StateCallback() {
                override fun onConfigured(configured: CameraCaptureSession) {
                    synchronized(lock) {
                        if (camera !== device) return
                        session = configured
                        runCatching {
                            val request = device.createCaptureRequest(CameraDevice.TEMPLATE_RECORD)
                                .apply { addTarget(surface) }
                                .build()
                            configured.setRepeatingRequest(request, null, handler)
                            media.start()
                            currentStartedAt = System.currentTimeMillis()
                            isRecording = true
                            DebugLog.add("ROAD CAMERA: recording ${size.width}x${size.height}")
                        }.onFailure {
                            DebugLog.add("ROAD CAMERA: could not record (${it.message})")
                            releaseLocked()
                        }
                    }
                }

                override fun onConfigureFailed(failed: CameraCaptureSession) = synchronized(lock) {
                    DebugLog.add("ROAD CAMERA: session refused")
                    releaseLocked()
                }
            },
            handler,
        )
    }

    private fun buildRecorder(size: Size, file: File): MediaRecorder {
        val media = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) MediaRecorder(appContext) else legacyRecorder()
        media.setVideoSource(MediaRecorder.VideoSource.SURFACE)
        media.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
        media.setOutputFile(file.absolutePath)
        media.setVideoEncoder(MediaRecorder.VideoEncoder.H264)
        media.setVideoSize(size.width, size.height)
        media.setVideoFrameRate(FRAME_RATE)
        media.setVideoEncodingBitRate(BITRATE)
        media.setOrientationHint(rotationDegrees)
        media.setMaxFileSize(SEGMENT_BYTES)
        media.setOnInfoListener { _, what, _ -> onRecorderInfo(what) }
        media.setOnErrorListener { _, what, _ ->
            synchronized(lock) {
                DebugLog.add("ROAD CAMERA: recorder error $what")
                releaseLocked()
            }
        }
        media.prepare()
        return media
    }

    @Suppress("DEPRECATION")
    private fun legacyRecorder() = MediaRecorder()

    /** The seamless hand-over from one file to the next. */
    private fun onRecorderInfo(what: Int) = synchronized(lock) {
        when (what) {
            MediaRecorder.MEDIA_RECORDER_INFO_MAX_FILESIZE_APPROACHING -> {
                val next = newSegmentFile()
                runCatching { recorder?.setNextOutputFile(next) }
                    .onSuccess { nextFile = next }
                    .onFailure { DebugLog.add("ROAD CAMERA: could not roll over (${it.message})") }
            }

            MediaRecorder.MEDIA_RECORDER_INFO_NEXT_OUTPUT_FILE_STARTED -> {
                val now = System.currentTimeMillis()
                currentFile?.let { finished += RoadSegment(it, currentStartedAt, now, rotationDegrees) }
                currentFile = nextFile
                currentStartedAt = now
                nextFile = null
                if (pins == 0) pruneLocked(now)
            }

            // Reached without a next file: the recorder has stopped itself.
            MediaRecorder.MEDIA_RECORDER_INFO_MAX_FILESIZE_REACHED -> releaseLocked()
        }
    }

    // -----------------------------------------------------------------------
    // Housekeeping
    // -----------------------------------------------------------------------

    private fun releaseLocked() {
        val wasRecording = isRecording
        isRecording = false
        runCatching { session?.stopRepeating() }
        runCatching { session?.close() }
        session = null
        // Stopping finalises the file being written, so it joins the finished ones.
        val stopped = recorder?.let { runCatching { it.stop() }.isSuccess } ?: false
        runCatching { recorder?.reset() }
        runCatching { recorder?.release() }
        recorder = null
        runCatching { camera?.close() }
        camera = null

        val file = currentFile
        if (wasRecording && stopped && file != null && file.length() > 0) {
            finished += RoadSegment(file, currentStartedAt, System.currentTimeMillis(), rotationDegrees)
        } else {
            file?.delete()
        }
        nextFile?.takeIf { it.length() == 0L }?.delete()
        currentFile = null
        nextFile = null

        thread?.quitSafely()
        thread = null
        handler = null
        if (pins == 0) pruneLocked(System.currentTimeMillis())
    }

    /** Drop finished files older than the window, and any stray file nothing refers to. */
    private fun pruneLocked(now: Long) {
        val expired = finished.filter { now - it.endedAt > RETAIN_MS }
        expired.forEach { it.file.delete() }
        finished.removeAll(expired.toSet())

        val known = finished.map { it.file }.toSet() + listOfNotNull(currentFile, nextFile)
        directory.listFiles()?.filter { it !in known }?.forEach { it.delete() }
    }

    private fun newSegmentFile(): File = File(directory, "road-${System.currentTimeMillis()}.mp4")

    private fun rearCamera(manager: CameraManager): String? =
        manager.cameraIdList.firstOrNull { id ->
            manager.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING) ==
                CameraCharacteristics.LENS_FACING_BACK
        }

    /** 720p where the lens offers it, otherwise the nearest smaller wide size it does. */
    private fun recordingSize(characteristics: CameraCharacteristics): Size? {
        val sizes = characteristics.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
            ?.getOutputSizes(MediaRecorder::class.java)
            ?.toList()
            .orEmpty()
        return sizes.firstOrNull { it.width == 1280 && it.height == 720 }
            ?: sizes.filter { it.width <= 1280 && it.width * 9 == it.height * 16 }.maxByOrNull { it.width }
            ?: sizes.filter { it.width <= 1920 }.maxByOrNull { it.width * it.height }
    }

    /**
     * Which way up the video plays: the lens's mounting angle less the screen's
     * current rotation, so a phone clipped to the dash in landscape records the
     * road level rather than on its side.
     */
    private fun orientationHint(characteristics: CameraCharacteristics): Int {
        val sensor = characteristics.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 90
        val rotation = appContext.getSystemService(DisplayManager::class.java)
            ?.getDisplay(Display.DEFAULT_DISPLAY)
            ?.rotation ?: Surface.ROTATION_0
        val screen = when (rotation) {
            Surface.ROTATION_90 -> 90
            Surface.ROTATION_180 -> 180
            Surface.ROTATION_270 -> 270
            else -> 0
        }
        return (sensor - screen + 360) % 360
    }

    companion object {
        /** How much road video the phone keeps. Long enough for a request to reach it. */
        const val RETAIN_MS = 3 * 60_000L

        private const val FRAME_RATE = 15
        private const val BITRATE = 1_500_000

        /** About ten seconds at [BITRATE]. */
        private const val SEGMENT_BYTES = BITRATE / 8L * 10
    }
}
