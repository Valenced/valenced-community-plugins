@file:JvmName("ChatBubbles")

package io.github.hawkff.valenced.chatbubbles

import android.graphics.Color
import android.graphics.Outline
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.InsetDrawable
import android.graphics.drawable.LayerDrawable
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import app.valenced.plugins.plugin
import app.valenced.xposed.api.DexFinder
import app.valenced.xposed.api.registerNativeMethod
import de.robv.android.xposed.XC_MethodHook
import de.robv.android.xposed.XposedBridge
import java.util.WeakHashMap
import kotlin.math.roundToInt

@Suppress("unused")
val chatBubbles = plugin {
    var renderer: Bubbles? = null
    start {
        renderer = Bubbles(dexFinder)
        registerNativeMethod("hawkff.chatbubbles.style") { args ->
            val radius = (args[0] as Number).toInt().coerceIn(0, 40)
            val avatar = (args[1] as Number).toInt().coerceIn(0, 24)
            val rgb = Color.parseColor(args[2] as String) and 0xffffff
            val alpha = ((args[3] as Number).toInt().coerceIn(0, 45) * 255 / 100) shl 24
            renderer?.update(Style(radius, avatar, rgb or alpha))
            null
        }
    }
    stop {
        renderer?.close()
        renderer = null
    }
}

private data class Style(val radius: Int, val avatar: Int, val tint: Int)
private class AvatarCorners(val radius: Float): ViewOutlineProvider() {
    override fun getOutline(view: View, outline: Outline) {
        outline.setRoundRect(0, 0, view.width, view.height, radius.coerceAtMost(minOf(view.width, view.height) / 2f))
    }
}
private data class Original(val background: Drawable?, val layer: Drawable,
                            val provider: ViewOutlineProvider?, val clipped: Boolean, val corners: AvatarCorners)

private class Bubbles(finder: DexFinder) {
    private val main = Handler(Looper.getMainLooper())
    private val bound = WeakHashMap<ViewGroup, Original>()
    private var style = Style(18, 20, 0x2d5865f2)
    private var avatarId = 0
    @Volatile private var closed = false

    private val binding = finder.findMethod {
        matcher {
            declaredClass("com.discord.chat.presentation.message.MessageView")
            usingEqStrings("message", "messageContext", "eventHandler")
        }
    } ?: error("Message view unavailable")

    private val hook = XposedBridge.hookMethod(binding, object : XC_MethodHook() {
        override fun beforeHookedMethod(param: MethodHookParam) {
            (param.thisObject as? ViewGroup)?.let(::restore)
        }
        override fun afterHookedMethod(param: MethodHookParam) {
            if (!closed && !param.hasThrowable()) (param.thisObject as? ViewGroup)?.let(::applyStyle)
        }
    })

    private fun avatar(view: ViewGroup): View? {
        if (avatarId == 0) avatarId = view.resources.getIdentifier("author_avatar", "id", view.context.packageName)
        if (avatarId == 0) return null
        for (i in 0 until view.childCount) {
            val child = view.getChildAt(i)
            if (child.id == avatarId) return child
        }
        return null
    }

    private fun applyStyle(view: ViewGroup) {
        val scale = view.resources.displayMetrics.density
        val old = view.background
        val tint = GradientDrawable().apply {
            cornerRadius = style.radius * scale
            setColor(style.tint)
        }
        val bubble = InsetDrawable(tint, (2 * scale).roundToInt(), 0, (2 * scale).roundToInt(), 0)
        val layer = if (old == null) bubble else LayerDrawable(arrayOf(old, bubble))
        val icon = avatar(view)
        val corners = AvatarCorners(style.avatar * scale)
        bound[view] = Original(old, layer, icon?.outlineProvider, icon?.clipToOutline ?: false, corners)
        setBackground(view, layer)
        icon?.outlineProvider = corners
        icon?.clipToOutline = true
    }

    private fun setBackground(view: View, value: Drawable?) {
        val left = view.paddingLeft
        val top = view.paddingTop
        val right = view.paddingRight
        val bottom = view.paddingBottom
        view.background = value
        view.setPadding(left, top, right, bottom)
    }

    private fun restore(view: ViewGroup) {
        val original = bound.remove(view) ?: return
        if (view.background === original.layer) setBackground(view, original.background)
        val icon = avatar(view) ?: return
        if (icon.outlineProvider === original.corners) {
            icon.outlineProvider = original.provider
            icon.clipToOutline = original.clipped
        }
    }

    fun update(next: Style) {
        main.post {
            if (closed || next == style) return@post
            style = next
            bound.keys.toList().forEach { view ->
                restore(view)
                applyStyle(view)
            }
        }
    }

    fun close() {
        closed = true
        hook.unhook()
        main.post { bound.keys.toList().forEach(::restore) }
    }
}
