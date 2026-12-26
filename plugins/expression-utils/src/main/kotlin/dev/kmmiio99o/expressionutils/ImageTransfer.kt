package dev.zaveqo.expressionutils

import android.app.Activity
import android.net.Uri

internal data class ImageTransferResult(
	val uri: Uri,
	val bytes: Int,
)

internal fun downloadImageToDownloads(
	activity: Activity,
	image: ImagePayload,
	fileName: String,
): ImageTransferResult {
	val uri = saveImageToDownloads(activity, fileName, image)
	return ImageTransferResult(uri, image.bytes.size)
}
