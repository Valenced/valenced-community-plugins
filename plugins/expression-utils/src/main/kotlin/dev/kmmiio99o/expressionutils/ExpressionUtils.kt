@file:JvmName("ExpressionUtils")

package dev.zaveqo.expressionutils

import app.valenced.bridge.asDelegate
import app.valenced.plugins.PluginScope
import app.valenced.plugins.plugin
import app.valenced.xposed.api.registerNativeAsyncMethod
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlin.coroutines.resume

@Suppress("UNUSED")
val expressionUtils = plugin {
	val storagePermission = LegacyStoragePermission()

	start {
		storagePermission.install()

		registerNativeAsyncMethod("${manifest.id}.copyImage") { args ->
			val (base64, mimeType, fileName) = args.toImageArgs()
			val activity = awaitAppActivity()
			val image = withContext(Dispatchers.IO) {
				copyImageToClipboard(
					activity,
					ImagePayload.fromBase64(base64, mimeType),
					fileName,
				)
			}
			mapOf("uri" to image.uri.toString(), "bytes" to image.bytes)
		}

		registerNativeAsyncMethod("${manifest.id}.downloadImage") { args ->
			val (base64, mimeType, fileName) = args.toImageArgs()
			val activity = awaitAppActivity()
			storagePermission.ensureGranted(activity)
			val image = withContext(Dispatchers.IO) {
				downloadImageToDownloads(
					activity,
					ImagePayload.fromBase64(base64, mimeType),
					fileName,
				)
			}
			mapOf("uri" to image.uri.toString(), "bytes" to image.bytes)
		}
	}

	stop {
		storagePermission.uninstall()
	}
}

private fun List<Any?>.toImageArgs(): Triple<String, String, String> {
	val args = asDelegate()
	val base64 by args.string()
	val mimeType by args.string()
	val fileName by args.string()
	require(fileName.matches(Regex("[A-Za-z0-9._-]{1,128}"))) {
		"Invalid image file name"
	}
	return Triple(base64, mimeType, fileName)
}

private suspend fun PluginScope.awaitAppActivity() =
	suspendCancellableCoroutine { continuation ->
		withAppActivity { activity ->
			if (continuation.isActive) continuation.resume(activity)
		}
	}
