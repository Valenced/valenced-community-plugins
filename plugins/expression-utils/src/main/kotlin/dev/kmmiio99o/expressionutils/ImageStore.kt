package dev.zaveqo.expressionutils

import android.app.Activity
import android.content.ContentValues
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore

internal fun canonicalImageName(requestedName: String, mimeType: String): String {
	val extension = mimeType.substringAfter("image/").let {
		if (it == "jpeg") "jpg" else it
	}
	return "${requestedName.substringBeforeLast('.', requestedName)}.$extension"
}
