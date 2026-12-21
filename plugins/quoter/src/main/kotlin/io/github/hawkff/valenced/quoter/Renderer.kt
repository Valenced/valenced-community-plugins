package io.github.hawkff.valenced.quoter

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import java.io.ByteArrayOutputStream

private const val WIDTH = 1080
private const val HEIGHT = 1350
private const val MARGIN = 88
private val protected = Regex("""-----BEGIN [^-]*PRIVATE KEY-----""", RegexOption.IGNORE_CASE)

private fun layout(text: String, size: Int, ink: Int, face: Typeface): StaticLayout {
    val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        typeface = face
        textSize = size.toFloat()
        color = ink
    }
    return StaticLayout.Builder.obtain(text, 0, text.length, paint, WIDTH - 2 * MARGIN)
        .setAlignment(Layout.Alignment.ALIGN_CENTER)
        .setLineSpacing(0f, 1.08f)
        .build()
}

internal fun render(text: String, author: String, light: Boolean): ByteArray {
    require(text.isNotBlank() && text.length <= 900 && author.isNotBlank() && author.length <= 80)
    require(!protected.containsMatchIn(text) && !protected.containsMatchIn(author) && "||" !in text)
    val ink = (if (light) 0xff202337 else 0xfff6f7fc).toInt()
    val accent = (if (light) 0xff37548c else 0xffa2c9ff).toInt()
    val signature = layout(author, 38, ink, Typeface.DEFAULT_BOLD)
    val available = HEIGHT - signature.height - 360
    val quote = (76 downTo 24 step 2).asSequence()
        .map { layout(text, it, ink, Typeface.SERIF) }
        .firstOrNull { it.height <= available } ?: error("Quote does not fit")
    val bitmap = Bitmap.createBitmap(WIDTH, HEIGHT, Bitmap.Config.ARGB_8888)
    try {
        val canvas = Canvas(bitmap)
        canvas.drawColor((if (light) 0xfff3f1e8 else 0xff181b2b).toInt())
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent; textSize = 140f; typeface = Typeface.SERIF }
        val top = (HEIGHT - quote.height - signature.height) / 2f
        canvas.drawText("“", MARGIN.toFloat(), top - 8f, paint)
        canvas.translate(MARGIN.toFloat(), top)
        quote.draw(canvas)
        canvas.translate(0f, quote.height + 48f)
        val center = WIDTH / 2f - MARGIN
        canvas.drawRect(center - 42, 0f, center + 42, 5f, paint)
        canvas.translate(0f, 36f)
        signature.draw(canvas)
        return ByteArrayOutputStream().use { out ->
            check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, out))
            out.toByteArray()
        }
    } finally {
        bitmap.recycle()
    }
}
