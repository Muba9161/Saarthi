package com.saarthi.core.voice

import android.content.Context
import androidx.annotation.StringRes
import com.saarthi.core.R
import com.saarthi.core.network.SocketMessage
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.time.Instant
import kotlin.math.roundToInt

/**
 * A warning the server wants said in the cab (`driver.warning` on this device's
 * own channel): figures only, worded here in the driver's language.
 */
@Serializable
data class DriverWarning(
    /** OVERSPEED, HARSH_BRAKING, HARSH_ACCELERATION, GEOFENCE_LEFT, GEOFENCE_ENTERED, ENGINE_HOT, NOT_CHARGING or FAULT_CODE. */
    val kind: String,
    val vehicleId: String,
    val occurredAt: String,
    val observedValue: Double? = null,
    val threshold: Double? = null,
    val unit: String? = null,
    val place: String? = null,
) {
    companion object {
        const val EVENT = "driver.warning"

        private val json = Json { ignoreUnknownKeys = true; explicitNulls = false }

        fun from(message: SocketMessage): DriverWarning? {
            if (message.type != EVENT) return null
            val payload = message.payload ?: return null
            return runCatching { json.decodeFromJsonElement(serializer(), payload) }.getOrNull()
        }
    }
}

/**
 * What the cab says, and when it says nothing.
 *
 * A warning is only worth saying while it is still true. Readings can reach the
 * server late (a phone that was out of signal sends its backlog in one go), so
 * anything older than [STALE_MS] stays quiet. The same kind is said once per
 * [REPEAT_MS]: the server raises an alert per rule with its own cooldown, but a
 * vehicle with both a phone and an adapter can see one harsh stop from two
 * sources, and a driver told twice in a breath learns to stop listening.
 */
class DriverWarningVoice(private val clock: () -> Long = System::currentTimeMillis) {

    /** A sentence to say: a string resource and what goes into it. */
    data class Phrase(@StringRes val id: Int, val args: List<Any> = emptyList())

    private val lastSaid = mutableMapOf<String, Long>()

    /** The sentence to say for [warning], in [context]'s language, or null to stay quiet. */
    fun sentenceFor(context: Context, warning: DriverWarning): String? =
        phraseFor(warning)?.let { context.getString(it.id, *it.args.toTypedArray()) }

    /** What to say for [warning], or null to stay quiet; counts as said when not null. */
    fun phraseFor(warning: DriverWarning): Phrase? {
        val now = clock()
        val at = runCatching { Instant.parse(warning.occurredAt).toEpochMilli() }.getOrNull() ?: return null
        if (now - at > STALE_MS) return null
        val previous = lastSaid[warning.kind]
        if (previous != null && now - previous < REPEAT_MS) return null
        val phrase = phrase(warning) ?: return null
        lastSaid[warning.kind] = now
        return phrase
    }

    private fun phrase(warning: DriverWarning): Phrase? {
        val observed = warning.observedValue?.roundToInt()
        val limit = warning.threshold?.roundToInt()
        val place = warning.place?.takeIf { it.isNotBlank() }
        return when (warning.kind) {
            "OVERSPEED" ->
                if (observed != null && limit != null) {
                    Phrase(R.string.warning_overspeed_figures, listOf(observed, limit))
                } else {
                    Phrase(R.string.warning_overspeed)
                }
            "HARSH_BRAKING" -> Phrase(R.string.warning_harsh_braking)
            "HARSH_ACCELERATION" -> Phrase(R.string.warning_harsh_acceleration)
            "GEOFENCE_LEFT" ->
                place?.let { Phrase(R.string.warning_geofence_left_named, listOf(it)) }
                    ?: Phrase(R.string.warning_geofence_left)
            "GEOFENCE_ENTERED" ->
                place?.let { Phrase(R.string.warning_geofence_entered_named, listOf(it)) }
                    ?: Phrase(R.string.warning_geofence_entered)
            "ENGINE_HOT" -> Phrase(R.string.warning_engine_hot)
            "NOT_CHARGING" -> Phrase(R.string.warning_not_charging)
            "FAULT_CODE" -> Phrase(R.string.warning_fault_code)
            // A kind this build does not know yet: silence rather than a wrong sentence.
            else -> null
        }
    }

    companion object {
        const val STALE_MS = 60_000L
        const val REPEAT_MS = 60_000L
    }
}
