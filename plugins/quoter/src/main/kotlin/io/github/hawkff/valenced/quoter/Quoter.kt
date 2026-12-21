@file:JvmName("Quoter")

package io.github.hawkff.valenced.quoter

import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import app.valenced.plugins.plugin
import app.valenced.xposed.api.registerNativeAsyncMethod
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout

@Suppress("unused")
val quoter = plugin {
    start {
        val context = CompletableDeferred<Context>()
        withAppContext { context.complete(it.applicationContext ?: it) }
        registerNativeAsyncMethod("hawkff.quoter.png") { args ->
            val text = args[0] as String
            val author = args[1] as String
            val bytes = withContext(Dispatchers.Default) { render(text, author, args[2] == true) }
            if (args[3] == true) {
                val app = withTimeout(5000) { context.await() }
                withContext(Dispatchers.IO) { save(app, bytes) }
                ""
            } else {
                "data:image/png;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP)
            }
        }
    }
}

private fun save(context: Context, bytes: ByteArray) {
    check(Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
    val resolver = context.contentResolver
    val values = ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, "quote-${System.currentTimeMillis()}.png")
        put(MediaStore.MediaColumns.MIME_TYPE, "image/png")
        put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Quotes")
        put(MediaStore.MediaColumns.IS_PENDING, 1)
    }
    val uri = requireNotNull(resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values))
    try {
        requireNotNull(resolver.openOutputStream(uri)).use { it.write(bytes) }
        values.clear()
        values.put(MediaStore.MediaColumns.IS_PENDING, 0)
        check(resolver.update(uri, values, null, null) == 1)
    } catch (error: Throwable) {
        resolver.delete(uri, null, null)
        throw error
    }
}
