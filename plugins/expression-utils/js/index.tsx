import { findExpressionModules, modules } from './common'
import { installDeveloperModePatch } from './patches/developerMode'
import { installEmojiSheetPatch } from './patches/emoji'
import { installReactionPatch } from './patches/reactions'
import { installStickerPatches } from './patches/stickers'
import { installTypingIndicatorPatch } from './patches/typingIndicator'
import { findEmojiUploadModules } from './utils/discordEmojiUpload'
import { findEmojiActionSheet } from './utils/openEmojiActionSheet'
import { configureToastApi } from './utils/toasts'

export default plugin({
	start({ cleanup, plugin, toasts }) {
		configureToastApi(toasts)
		cleanup(() => configureToastApi(undefined))
		cleanup(
			() => {
				modules.stickerCreationActions = undefined
				modules.stickerUtils = undefined
				modules.emojiSlotUtils = undefined
				modules.avatarUtils = undefined
				modules.stickerStore = undefined
				modules.stickerDetailSheet = undefined
				modules.fileManagerUtils = undefined
			},
			...findExpressionModules(),
			...findEmojiUploadModules(),
			findEmojiActionSheet(),
		)

		const reportError = (error: unknown) => plugin.reportError(error)
		installDeveloperModePatch(cleanup)
		installEmojiSheetPatch(cleanup, reportError)
		installStickerPatches(cleanup, reportError)
		installReactionPatch(cleanup, reportError)
		installTypingIndicatorPatch(cleanup, reportError)
	},
})
