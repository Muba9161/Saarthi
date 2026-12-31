package com.saarthi.design

import android.content.res.Resources
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.annotation.DrawableRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * A photograph decoded once, small, off the main thread, and shared.
 *
 * A list of forty vehicles is forty rows asking for the same six pictures, and
 * a home is drawn again each time somebody comes back to it. Decoding the
 * 1000-pixel originals there, on the main thread, is what makes a modest phone
 * stutter. Each picture is decoded at half size the first time it is asked for
 * and handed to everything after that.
 */
@Composable
fun rememberPhoto(@DrawableRes id: Int): ImageBitmap? {
    val resources = LocalContext.current.resources
    val photo by produceState(Thumbnails.get(id), id) {
        // Reset first: a card that changes its vehicle must not keep the last one.
        value = Thumbnails.get(id)
        if (value == null) value = withContext(Dispatchers.Default) { Thumbnails.load(resources, id) }
    }
    return photo
}

private object Thumbnails {
    private val cache = LruCache<Int, ImageBitmap>(24)

    fun get(id: Int): ImageBitmap? = cache.get(id)

    fun load(resources: Resources, id: Int): ImageBitmap? {
        cache.get(id)?.let { return it }
        val options = BitmapFactory.Options().apply { inSampleSize = 2 }
        val bitmap = BitmapFactory.decodeResource(resources, id, options) ?: return null
        return bitmap.asImageBitmap().also { cache.put(id, it) }
    }
}
