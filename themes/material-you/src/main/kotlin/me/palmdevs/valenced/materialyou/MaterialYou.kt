@file:JvmName("MaterialYou")

package me.palmdevs.valenced.materialyou

import android.app.AndroidAppHelper
import android.app.WallpaperManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import app.valenced.bridge.asDelegate
import app.valenced.plugins.plugin
import app.valenced.xposed.api.registerNativeAsyncMethod
import app.valenced.xposed.api.registerNativeMethod
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import kotlin.math.roundToInt
import kotlin.math.sqrt

private val Palettes = arrayOf("accent1", "accent2", "accent3", "neutral1", "neutral2")
private val Shades = intArrayOf(0, 10, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000)

// Android 14+
private val SurfaceRoles = arrayOf(
    "background", "surface", "surface_dim", "surface_bright",
    "surface_container_lowest", "surface_container_low", "surface_container",
    "surface_container_high", "surface_container_highest",
    "on_surface", "inverse_surface", "inverse_on_surface",
)

// Same size Android extracts wallpaper colors at
private const val MaxPixels = 112 * 112

@Suppress("UNUSED")
val materialYou = plugin {
    start {
        registerNativeMethod("palmdevs.material-you.palette") { palette() }
        registerNativeAsyncMethod("palmdevs.material-you.pixels") { args ->
            val uri by args.asDelegate().string()
            pixels(uri)
        }
    }
}

/** `null` before Android 12 */
private fun palette(): String? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return null
    val context = AndroidAppHelper.currentApplication() ?: return null
    val color = { name: String ->
        val id = android.R.color::class.java.getField("system_$name").getInt(null)
        "#%06x".format(context.getColor(id) and 0xFFFFFF)
    }

    val json = JSONObject()
    for (name in Palettes) json.put(name, JSONArray(Shades.map { color("${name}_$it") }))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
        json.put("surface", JSONArray(SurfaceRoles.flatMap { listOf(color("${it}_light"), color("${it}_dark")) }))

    // Live wallpapers may have no colors
    val primary = WallpaperManager.getInstance(context).getWallpaperColors(WallpaperManager.FLAG_SYSTEM)?.primaryColor
    json.put("seed", primary?.let { "#%06x".format(it.toArgb() and 0xFFFFFF) } ?: color("accent1_500"))
    return json.toString()
}

/** Opaque ARGB pixels of a downscaled image (file:// or content://) */
private fun pixels(uri: String): String {
    val context = checkNotNull(AndroidAppHelper.currentApplication()) { "No application context" }
    val source = Uri.parse(uri).takeIf { it.scheme != null } ?: Uri.fromFile(File(uri))
    val open = { checkNotNull(context.contentResolver.openInputStream(source)) { "Cannot read $uri" } }

    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    open().use { BitmapFactory.decodeStream(it, null, bounds) }
    val area = bounds.outWidth.toLong() * bounds.outHeight
    check(area > 0) { "Not an image: $uri" }

    val options = BitmapFactory.Options().apply {
        inSampleSize = Integer.highestOneBit(sqrt(area.toDouble() / MaxPixels).toInt().coerceAtLeast(1))
    }
    val decoded = checkNotNull(open().use { BitmapFactory.decodeStream(it, null, options) }) { "Not an image: $uri" }
    val scale = sqrt(MaxPixels.toDouble() / (decoded.width * decoded.height)).coerceAtMost(1.0)
    val bitmap = Bitmap.createScaledBitmap(
        decoded,
        (decoded.width * scale).roundToInt().coerceAtLeast(1),
        (decoded.height * scale).roundToInt().coerceAtLeast(1),
        true,
    )

    val pixels = IntArray(bitmap.width * bitmap.height)
    bitmap.getPixels(pixels, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height)
    if (bitmap !== decoded) bitmap.recycle()
    decoded.recycle()

    return JSONArray(pixels.filter { it ushr 24 == 0xFF }.map { it.toLong() and 0xFFFFFFFFL }).toString()
}
