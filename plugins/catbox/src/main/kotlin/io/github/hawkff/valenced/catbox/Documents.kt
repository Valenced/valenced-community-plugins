@file:JvmName("Documents")

package io.github.hawkff.valenced.catbox

import android.app.Activity
import android.content.ContentResolver
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import app.valenced.plugins.PluginScope
import app.valenced.plugins.plugin
import app.valenced.xposed.api.registerNativeAsyncMethod
import app.valenced.xposed.api.registerNativeMethod
import de.robv.android.xposed.XC_MethodHook
import de.robv.android.xposed.XposedBridge
import java.io.File
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout

@Suppress("unused")
val documents = plugin {
    var picker: Picker? = null
    start {
        val current = Picker(this)
        picker = current
        registerNativeAsyncMethod("hawkff.catbox.pick") { current.pick() }
        registerNativeMethod("hawkff.catbox.release") { args ->
            (args.firstOrNull() as? String)?.let(current::release)
            null
        }
    }
    stop {
        picker?.close()
        picker = null
    }
}

private data class Picked(val resolver: ContentResolver, val cache: File, val uri: Uri)
private val sequence = AtomicInteger()

private class Picker(private val scope: PluginScope) {
    private val pending = AtomicReference<CompletableDeferred<Picked?>?>()
    private var selected: File? = null
    @Volatile private var closed = false

    @Synchronized
    fun release(handle: String) {
        if (selected?.name == handle) {
            selected?.delete()
            selected = null
        }
    }

    @Synchronized
    fun close() {
        closed = true
        pending.getAndSet(null)?.cancel()
        selected?.delete()
        selected = null
    }

    suspend fun pick(): Any? {
        val result = CompletableDeferred<Picked?>()
        synchronized(this@Picker) {
            check(!closed && selected == null && pending.compareAndSet(null, result))
        }
        val request = 0x5800 + (sequence.incrementAndGet() and 0x3ff)
        val hook = AtomicReference<XC_MethodHook.Unhook?>()
        try {
            scope.withAppActivity { activity ->
                activity.runOnUiThread {
                    if (!result.isActive) return@runOnUiThread
                    try {
                        check(!activity.isFinishing && !activity.isDestroyed)
                        val taskId = activity.taskId
                        val cls: Class<*> = activity.javaClass
                        val callback = generateSequence(cls) { it.superclass }
                            .firstNotNullOf { parent ->
                                parent.declaredMethods.firstOrNull { method ->
                                    method.name == "onActivityResult" && method.parameterTypes.contentEquals(
                                        arrayOf(Integer.TYPE, Integer.TYPE, Intent::class.java))
                                }
                            }
                        hook.set(XposedBridge.hookMethod(callback, object: XC_MethodHook() {
                            override fun beforeHookedMethod(param: MethodHookParam) {
                                if (param.args[0] != request || !result.isActive) return
                                // Rotation can recreate the owning activity while the picker is open.
                                val receiver = param.thisObject as? Activity ?: return
                                if (receiver.javaClass != cls || receiver.taskId != taskId) return
                                val intent = param.args[2] as? Intent
                                val uri = intent?.data
                                val document = if (param.args[1] == Activity.RESULT_OK && uri != null &&
                                    uri.scheme == ContentResolver.SCHEME_CONTENT && intent.clipData == null)
                                    Picked(receiver.contentResolver, receiver.cacheDir, uri) else null
                                if (result.complete(document)) param.result = null
                            }
                        }))
                        if (result.isActive) {
                            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                                addCategory(Intent.CATEGORY_OPENABLE)
                                type = "*/*"
                            }
                            activity.startActivityForResult(intent, request)
                        } else hook.getAndSet(null)?.unhook()
                    } catch (error: Exception) {
                        result.completeExceptionally(error)
                    }
                }
            }
            val picked = try { withTimeout(300_000) { result.await() } } finally {
                result.cancel()
                hook.getAndSet(null)?.unhook()
            }
            return picked?.let { stage(it) }
        } catch (error: Throwable) {
            synchronized(this) {
                selected?.delete()
                selected = null
            }
            throw error
        } finally {
            pending.compareAndSet(result, null)
        }
    }

    private suspend fun stage(doc: Picked) = withContext(Dispatchers.IO) {
        val name = doc.resolver.query(doc.uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
            ?.use { cursor -> if (cursor.moveToFirst()) cursor.getString(0) else null }
        require(!name.isNullOrBlank() && name.length <= 512)
        val folder = File(doc.cache, "hawkff.catbox")
        check(folder.mkdirs() || folder.isDirectory)
        // The process may have exited before the last picker result was released.
        folder.listFiles()?.filter { it.isFile && it.name.startsWith("upload-") && it.extension == "tmp" }
            ?.forEach { it.delete() }
        val copy = File.createTempFile("upload-", ".tmp", folder)
        try {
            requireNotNull(doc.resolver.openInputStream(doc.uri)).use { input ->
                copy.outputStream().use { output ->
                    copyBounded(input, output) { ensureActive(); check(!closed) }
                }
            }
            val response = mapOf("path" to Uri.fromFile(copy).toString(), "filename" to name,
                "size" to copy.length().toInt(), "mime" to "application/octet-stream", "handle" to copy.name)
            synchronized(this@Picker) {
                ensureActive()
                check(!closed)
                selected = copy
            }
            response
        } catch (error: Throwable) {
            copy.delete()
            throw error
        }
    }
}
