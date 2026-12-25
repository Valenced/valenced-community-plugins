import {
	getModuleWithImportedPath,
	lookupModuleWithImportedPath,
} from '@valenced/discord/utils/modules/finders'
import { getModules, lookupModule } from '@valenced/modules/finders'
import { withDependencies, withProps } from '@valenced/modules/finders/filters'
import { getModuleDependencies } from '@valenced/modules/metro'
import type { Guild, StickerNode } from './types'

export const EMOJI_FACE_ICONS = [
	'EmojiAngryFaceWithHornsIcon',
	'EmojiColdFaceIcon',
	'EmojiCowboyHatFaceIcon',
	'EmojiCryingFaceIcon',
	'EmojiDisguisedFaceIcon',
	'EmojiFaceVomitingIcon',
	'EmojiFaceWithMonocleIcon',
	'EmojiFaceWithSpiralEyesIcon',
	'EmojiFrowningFaceIcon',
	'EmojiMeltingFaceIcon',
	'EmojiMoneyMouthFaceIcon',
	'EmojiNerdFaceIcon',
	'EmojiPartyingFaceIcon',
	'EmojiRollingOnTheFloorLaughingIcon',
	'EmojiSalutingFaceIcon',
	'EmojiSkullIcon',
	'EmojiSlightlySmilingFaceIcon',
	'EmojiSmilingFaceWithHeartsIcon',
	'EmojiSmilingFaceWithHornsIcon',
	'EmojiSmilingFaceWithSunglassesIcon',
	'EmojiSquintingFaceWithTongueIcon',
	'EmojiUpsideDownFaceIcon',
	'EmojiWoozyFaceIcon',
	'EmojiZanyFaceIcon',
] as const

interface StickerCreationActions {
	createGuildSticker(options: {
		guildId: string
		name: string
		tags: string
		description: string
		uri: string
		mimeType: string
		platform: 'mobile'
		originalMd5: null
	}): Promise<unknown>
}

interface StickerUtils {
	getStickerAssetUrl(
		sticker: { id: string; format_type: number },
		options?: { isPreview?: boolean; size?: number },
	): string
	// Disambiguates StickersUtils from the Sticker.tsx preview wrapper.
	getStickerFormatTypeFromFileType(fileType: string): number
	getFilenameForSticker(sticker: { name: string; format_type: number }): string
}

// Discord's FileManagerUtils wrapper.
interface FileManagerUtils {
	writeFile(
		directory: 'cache' | 'documents' | 'shared',
		path: string,
		data: string,
		encoding: 'base64' | 'utf8',
	): Promise<string>
	removeFile(
		directory: 'cache' | 'documents' | 'shared',
		path: string,
	): Promise<unknown>
	clearFolder(
		directory: 'cache' | 'documents' | 'shared',
		path: string,
	): Promise<unknown>
}

interface EmojiSlotUtils {
	getMaxEmojiSlots(guild: Guild): number
	getTotalStickerCountForTier(guild: Guild): number
}

interface AvatarUtils {
	getEmojiURL(options: { id: string; animated: boolean; size: number }): string
}

interface StickerDetailSheet {
	showStickerDetailActionSheet(options: {
		renderableSticker: unknown
		channel: unknown
	}): void
	hideStickerDetailActionSheet(): void
}

export const modules: {
	stickerCreationActions?: StickerCreationActions
	stickerUtils?: StickerUtils
	emojiSlotUtils?: EmojiSlotUtils
	avatarUtils?: AvatarUtils
	stickerStore?: {
		getStickerById(id: string): Partial<StickerNode> | undefined
	}
	stickerDetailSheet?: StickerDetailSheet
	fileManagerUtils?: FileManagerUtils
} = {}

export function initializeStickerDetailSheet(moduleId: number) {
	for (const dependencyId of getModuleDependencies(moduleId) ?? []) {
		const exports = __r(dependencyId)
		if (
			typeof exports?.showStickerDetailActionSheet === 'function' &&
			typeof exports.hideStickerDetailActionSheet === 'function'
		) {
			modules.stickerDetailSheet = exports as StickerDetailSheet
			return
		}
	}
}

export function initializeEmojiSlotUtils() {
	if (modules.emojiSlotUtils) return
	const [, guildStoreId] = lookupModuleWithImportedPath('stores/GuildStore.tsx')
	const [, userStoreId] = lookupModuleWithImportedPath('stores/UserStore.tsx')
	if (guildStoreId === undefined || userStoreId === undefined) return
	const [slotUtils] = lookupModule(
		withDependencies(
			withDependencies.unordered([guildStoreId, userStoreId]),
		).and(withProps<EmojiSlotUtils>('getMaxEmojiSlots')),
	)
	if (slotUtils) modules.emojiSlotUtils = slotUtils
}

export function findExpressionModules() {
	return [
		getModules(
			withProps<StickerCreationActions>('createGuildSticker'),
			value => {
				modules.stickerCreationActions = value
			},
		),
		getModules(
			withProps<StickerUtils>(
				'getStickerAssetUrl',
				'getStickerFormatTypeFromFileType',
				'getFilenameForSticker',
			),
			value => {
				modules.stickerUtils = value
			},
		),
		getModules(
			withProps<EmojiSlotUtils>(
				'getMaxEmojiSlots',
				'getTotalStickerCountForTier',
			),
			value => {
				modules.emojiSlotUtils = value
			},
		),
		getModules(withProps<AvatarUtils>('getEmojiURL'), value => {
			modules.avatarUtils = value
		}),
		getModuleWithImportedPath<{
			default: {
				getStickerById(id: string): Partial<StickerNode> | undefined
			}
		}>('modules/stickers/StickersStore.tsx', ({ default: stickerStore }) => {
			modules.stickerStore = stickerStore
		}),
		getModules(
			withProps<FileManagerUtils>('writeFile', 'removeFile', 'clearFolder'),
			value => {
				modules.fileManagerUtils = value
			},
		),
	]
}
