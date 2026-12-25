import { lookupModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { onModuleFinishedImporting } from '@valenced/discord/utils/modules/metro/subscriptions'
import { getModuleDependencies } from '@valenced/modules/metro'
import { modules } from '../common'

type EmojiActionSheetNode =
	| { id: string; alt: string; src: string }
	| { surrogate: string; content: string }

type ShowEmojiActionSheet = (emojiNode: EmojiActionSheetNode) => void

const EMOJI_ACTION_SHEET_PATH =
	'modules/messages/native/emoji/showEmojiActionSheet.tsx'
const EMOJI_ACTION_SHEET_IMPORTERS = new Set([
	'components_native/chat/contentHandlers.tsx',
	'modules/emoji_picker/native/components/openEmojiActionSheet.tsx',
	'modules/markup/MarkupReactRules.native.tsx',
])

let showEmojiActionSheet: ShowEmojiActionSheet | undefined
let pendingEmojiAction: EmojiActionSheetNode | undefined

function captureEmojiActionSheet() {
	const [module] = lookupModuleWithImportedPath<{
		default: ShowEmojiActionSheet
	}>(EMOJI_ACTION_SHEET_PATH)
	if (typeof module?.default !== 'function') return
	showEmojiActionSheet = module.default
	if (!pendingEmojiAction) return
	showEmojiActionSheet(pendingEmojiAction)
	pendingEmojiAction = undefined
}

function initializeEmojiActionSheetFromDependencies(moduleId: number) {
	for (const dependencyId of getModuleDependencies(moduleId) ?? []) {
		__r(dependencyId)
	}
	captureEmojiActionSheet()
}

export function findEmojiActionSheet() {
	const cancel = onModuleFinishedImporting((moduleId, path) => {
		if (path === EMOJI_ACTION_SHEET_PATH) captureEmojiActionSheet()
		else if (EMOJI_ACTION_SHEET_IMPORTERS.has(path))
			initializeEmojiActionSheetFromDependencies(moduleId)
	})

	for (const path of EMOJI_ACTION_SHEET_IMPORTERS) {
		const [, moduleId] = lookupModuleWithImportedPath(path)
		if (moduleId !== undefined)
			initializeEmojiActionSheetFromDependencies(moduleId)
	}

	return () => {
		cancel()
		showEmojiActionSheet = undefined
		pendingEmojiAction = undefined
	}
}

export function emojiSrc(id: string, animated?: boolean, size = 128) {
	return (
		modules.avatarUtils?.getEmojiURL({
			id,
			animated: animated ?? false,
			size,
		}) ??
		`https://cdn.discordapp.com/emojis/${id}.webp?size=${size}${animated ? '&animated=true' : ''}`
	)
}

/** Opens Discord's sheet, queuing the request until its native helper initializes. */
export function openEmojiActionSheet(emoji: {
	id: string
	name?: string
	animated?: boolean
}): void {
	const emojiNode = {
		id: emoji.id,
		alt: emoji.name ?? '',
		src: emojiSrc(emoji.id, emoji.animated),
	}
	if (showEmojiActionSheet) showEmojiActionSheet(emojiNode)
	else pendingEmojiAction = emojiNode
}

export function openUnicodeEmojiActionSheet(
	surrogate: string,
	name?: string,
): void {
	const emojiNode = {
		surrogate,
		content: name ? `:${name}:` : surrogate,
	}
	if (showEmojiActionSheet) showEmojiActionSheet(emojiNode)
	else pendingEmojiAction = emojiNode
}
