package dev.kmmiio99o.expressionutils

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import java.io.File
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

private const val CLIPBOARD_DIRECTORY = "expression-utils-clipboard"
private const val CLIPBOARD_FILE_RETENTION_MS = 24 * 60 * 60 * 1000L
private const val FILE_PROVIDER_CLASS = "androidx.core.content.FileProvider"

internal suspend fun copyImageToClipboard(
	activity: Activity,
	url: String,
	fileName: String,
): ImageTransferResult {
	val image = fetchImage(url)
	val file = saveImageForClipboard(activity, image)
	val uri = try {
		fileProviderUri(activity, file)
	} catch (error: Throwable) {
		file.delete()
		throw error
	}
	try {
		suspendCancellableCoroutine<Unit> { continuation ->
			activity.runOnUiThread {
				try {
					val clipboard = checkNotNull(
						activity.getSystemService(ClipboardManager::class.java),
					) { "Android clipboard is unavailable" }
					// An Intent with the grant flag on the clip item lets any app paste.
					val intent = Intent().addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
					val item = ClipData.Item(null, intent, uri)
					clipboard.setPrimaryClip(ClipData(fileName, arrayOf(image.mimeType), item))
					continuation.resume(Unit)
				} catch (error: Throwable) {
					continuation.resumeWith(Result.failure(error))
				}
			}
		}
	} catch (error: Throwable) {
		file.delete()
		throw error
	}

	return ImageTransferResult(uri, image.bytes.size)
}

private fun saveImageForClipboard(activity: Activity, image: ImagePayload): File {
	val directory = File(activity.filesDir, CLIPBOARD_DIRECTORY)
	check(directory.isDirectory || directory.mkdirs()) {
		"Unable to create the clipboard image cache"
	}
	pruneClipboardFiles(directory)
	val extension = canonicalImageName("clipboard", image.mimeType)
		.substringAfterLast('.')
	val file = File.createTempFile("image-", ".$extension", directory)
	try {
		file.outputStream().use { it.write(image.bytes) }
		return file
	} catch (error: Throwable) {
		file.delete()
		throw error
	}
}

private fun fileProviderUri(activity: Activity, file: File): Uri {
	val providers = activity.packageManager.getPackageInfo(
		activity.packageName,
		PackageManager.GET_PROVIDERS,
	).providers
	val authority = checkNotNull(
		providers
			?.firstOrNull {
				it.name == FILE_PROVIDER_CLASS && it.grantUriPermissions
			}
			?.authority
			?.substringBefore(';'),
	) { "The app's image FileProvider is unavailable" }
	val relativePath = file.relativeTo(activity.filesDir)
	return Uri.Builder()
		.scheme("content")
		.authority(authority)
		.appendPath("files")
		.apply {
			relativePath.path
				.split(File.separatorChar)
				.filter(String::isNotEmpty)
				.forEach(::appendPath)
		}
		.build()
}

private fun pruneClipboardFiles(directory: File) {
	val cutoff = System.currentTimeMillis() - CLIPBOARD_FILE_RETENTION_MS
	for (file in checkNotNull(directory.listFiles()) {
		"Unable to list clipboard image cache"
	}) {
		if (file.isFile && file.lastModified() < cutoff && !file.delete()) {
			error("Unable to remove an expired clipboard image")
		}
	}
}
