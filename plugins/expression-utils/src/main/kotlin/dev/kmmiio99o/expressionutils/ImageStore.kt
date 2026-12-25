package dev.kmmiio99o.expressionutils

import android.app.Activity
import android.content.ContentValues
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore

internal fun canonicalImageName(requestedName: String, mimeType: String): String {
	val extension = when (mimeType) {
		"image/gif" -> "gif"
		"image/apng" -> "apng"
		"image/jpeg" -> "jpg"
		"image/webp" -> "webp"
		else -> "png"
	}
	return "${requestedName.substringBeforeLast('.', requestedName)}.$extension"
}
