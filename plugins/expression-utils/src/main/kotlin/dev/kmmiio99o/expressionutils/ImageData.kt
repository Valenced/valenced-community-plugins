package dev.zaveqo.expressionutils

import android.util.Base64

internal const val MAX_IMAGE_BYTES = 50 * 1024 * 1024

internal data class ImagePayload(
	val bytes: ByteArray,
	val mimeType: String,
) {
	companion object {
		fun fromBase64(base64: String, mimeType: String): ImagePayload {
			require(mimeType in SUPPORTED_IMAGE_TYPES) { "Unsupported image type" }
			require(base64.length <= ((MAX_IMAGE_BYTES + 2) / 3) * 4) {
				"Image exceeds the 50 MB limit"
			}
			val bytes = Base64.decode(base64, Base64.NO_WRAP)
			require(bytes.isNotEmpty()) { "Downloaded image is empty" }
			require(bytes.size <= MAX_IMAGE_BYTES) { "Image exceeds the 50 MB limit" }
			return ImagePayload(bytes, mimeType)
		}
	}
}

private val SUPPORTED_IMAGE_TYPES = setOf(
	"image/png",
	"image/apng",
	"image/jpeg",
	"image/webp",
	"image/gif",
)
