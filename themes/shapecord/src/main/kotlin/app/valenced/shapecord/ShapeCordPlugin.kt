@file:JvmName("ShapeCordPlugin")

package app.valenced.shapecord

import android.graphics.Outline
import android.view.View
import android.view.ViewOutlineProvider
import app.valenced.plugins.plugin
import app.valenced.xposed.api.registerNativeMethod
import de.robv.android.xposed.XC_MethodHook
import de.robv.android.xposed.XposedBridge
import de.robv.android.xposed.XposedHelpers

@Suppress("UNUSED")
val shapeCordPlugin = plugin {
    var roundedProfiles = false
    var unhooks = emptyList<XC_MethodHook.Unhook>()
    var avatarId = 0

    fun avatarView(view: View): View? {
        if (avatarId == 0) {
            avatarId = runCatching {
                view.resources.getIdentifier(
                    "author_avatar",
                    "id",
                    view.context.packageName,
                )
            }.getOrDefault(0)
        }
        return if (avatarId == 0) null else view.findViewById(avatarId)
    }

    fun applyAvatar(view: View) {
        if (!roundedProfiles) return
        val avatar = avatarView(view) ?: return
        avatar.clipToOutline = true
        avatar.outlineProvider = object : ViewOutlineProvider() {
            override fun getOutline(v: View, outline: Outline) {
                val radius = 6f * v.resources.displayMetrics.density
                outline.setRoundRect(0, 0, v.width, v.height, radius)
            }
        }
        avatar.invalidateOutline()
    }

    start {
        registerNativeMethod("shapecord.setRoundedProfiles") { args ->
            roundedProfiles = args.firstOrNull() == "1"
            null
        }

        val viewClass = runCatching {
            XposedHelpers.findClass(
                "com.discord.chat.presentation.message.MessageView",
                dexFinder.classLoader,
            )
        }.getOrNull() ?: run {
            log.w("MessageView not found; chat avatars will stay round")
            return@start
        }

        val hook = object : XC_MethodHook() {
            override fun afterHookedMethod(param: MethodHookParam) {
                (param.thisObject as? View)?.let(::applyAvatar)
            }
        }

        unhooks = buildList {
            viewClass.declaredConstructors.forEach {
                add(XposedBridge.hookMethod(it, hook))
            }

            viewClass.declaredMethods
                .filter { it.name == "a" || it.name == "e" }
                .forEach { add(XposedBridge.hookMethod(it, hook)) }
        }
    }

    stop {
        unhooks.forEach { it.unhook() }
        unhooks = emptyList()
    }
}
