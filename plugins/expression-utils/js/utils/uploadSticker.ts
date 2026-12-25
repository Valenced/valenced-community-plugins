import { modules } from '../common'
import { StickerFormat } from '../types'
import { getExpressionAsset } from './expressionAsset'
import { deleteStagedStickerImage, stageStickerImage } from './stickerImage'
import { showToast, UPLOAD_TOAST_KEY, uploadSpinner } from './toasts'
import type { StickerNode } from '../types'

function uploadError(error: unknown) {
	if (error && typeof error === 'object' && 'body' in error) {
		const body = error.body
		if (body && typeof body === 'object') {
			if ('name' in body && Array.isArray(body.name)) return body.name.join('/')
			if ('message' in body && typeof body.message === 'string')
				return body.message
		}
	}
	return error instanceof Error ? error.message : String(error)
}

export async function uploadSticker(
	guildId: string,
	sticker: StickerNode,
	name: string,
) {
	const actions = modules.stickerCreationActions
	if (typeof actions?.createGuildSticker !== 'function') {
		showToast(
			'EXPRESSION_UTILS_UPLOAD_STICKER_UNAVAILABLE',
			'Discord sticker upload is unavailable.',
			'critical',
		)
		return
	}

	let staged: Awaited<ReturnType<typeof stageStickerImage>> | undefined
	showToast(UPLOAD_TOAST_KEY, 'Preparing sticker', 'default', {
		duration: 0,
		icon: uploadSpinner,
		subtitle: 'Downloading and preparing the sticker image.',
	})
	try {
		const asset = getExpressionAsset(sticker)
		if (
			![StickerFormat.PNG, StickerFormat.APNG, StickerFormat.GIF].includes(
				sticker.format_type as 1 | 2 | 4,
			)
		) {
			throw new Error('This sticker format cannot be cloned.')
		}
		staged = await stageStickerImage(
			asset.url,
			`sticker-${sticker.id}.${asset.extension}`,
			asset.mimeType,
		)
		showToast(UPLOAD_TOAST_KEY, 'Uploading sticker', 'default', {
			duration: 0,
			icon: uploadSpinner,
			subtitle: `Adding "${name.trim() || sticker.name}" to this server.`,
		})
		await actions.createGuildSticker({
			guildId,
			name: name.trim() || sticker.name,
			tags: sticker.tags?.trim().slice(0, 200) || '✨',
			description: '',
			uri: staged.uri,
			mimeType: staged.mimeType,
			platform: 'mobile',
			originalMd5: null,
		})
		showToast(UPLOAD_TOAST_KEY, 'Sticker cloned', 'success', {
			duration: 3000,
			subtitle: `"${name.trim() || sticker.name}" is ready on the server.`,
		})
	} catch (error) {
		showToast(UPLOAD_TOAST_KEY, 'Sticker clone failed', 'critical', {
			duration: 3000,
			subtitle: uploadError(error).slice(0, 300),
		})
	} finally {
		if (staged) {
			try {
				await deleteStagedStickerImage(staged)
			} catch (error) {
				showToast(
					UPLOAD_TOAST_KEY,
					'Temporary sticker cleanup failed',
					'critical',
					{
						duration: 3000,
						subtitle: uploadError(error).slice(0, 300),
					},
				)
			}
		}
	}
}
