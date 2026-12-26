import { Platform } from 'react-native'
import { getExpressionAsset } from './expressionAsset'
import { fetchImageAsBase64 } from './imageData'
import { copyImageIos, downloadImageIos } from './iosImageActions'
import { copyImage, downloadImage } from './native'
import { showToast } from './toasts'
import type { EmojiNode, StickerNode } from '../types'

type ReportError = (error: unknown) => void

interface ImageRequest {
	url: string
	fileName: string
	mimeType?: string
}

let reportError: ReportError | undefined

export function configureImageActionReporter(
	reporter: ReportError | undefined,
) {
	reportError = reporter
}

function errorText(error: unknown) {
	return error instanceof Error ? error.message : String(error)
}

function reportImageActionError(action: string, error: unknown) {
	if (!reportError)
		throw new Error('Image action error reporter is not initialized')
	reportError(new Error(`${action}: ${errorText(error)}`, { cause: error }))
}

async function copyImageAction(resolve: () => ImageRequest) {
	try {
		const { url, fileName, mimeType } = resolve()
		const image = await fetchImageAsBase64(url, mimeType)
		if (Platform.OS === 'ios') {
			await copyImageIos(image.base64)
		} else {
			await copyImage(image.base64, image.mimeType, fileName)
		}
		showToast('EXPRESSION_UTILS_COPY_IMAGE', 'Image copied')
	} catch (error) {
		reportImageActionError('Failed to copy image', error)
		showToast(
			'EXPRESSION_UTILS_COPY_IMAGE',
			`Failed to copy image: ${errorText(error)}`,
			'critical',
		)
	}
}

export function copyAsImage(url: string, fileName: string) {
	return copyImageAction(() => ({ url, fileName }))
}

export function copyStickerAsImage(sticker: StickerNode) {
	return copyImageAction(() => {
		const asset = getExpressionAsset(sticker, true)
		return {
			url: asset.url,
			fileName: `sticker-${sticker.id}.${asset.extension}`,
			mimeType: asset.mimeType,
		}
	})
}

async function downloadImageAction(resolve: () => ImageRequest) {
	try {
		const { url, fileName, mimeType } = resolve()
		const image = await fetchImageAsBase64(url, mimeType)
		if (Platform.OS === 'ios') {
			await downloadImageIos(image.base64, image.mimeType, fileName)
			showToast(
				'EXPRESSION_UTILS_DOWNLOAD',
				'Choose "Save Image" in the share sheet.',
			)
			return
		}
		await downloadImage(image.base64, image.mimeType, fileName)
		showToast('EXPRESSION_UTILS_DOWNLOAD', 'Image saved to Downloads.')
	} catch (error) {
		reportImageActionError('Failed to download image', error)
		showToast(
			'EXPRESSION_UTILS_DOWNLOAD',
			`Download failed: ${errorText(error)}`,
			'critical',
		)
	}
}

export function downloadEmoji(emoji: EmojiNode) {
	const extension =
		emoji.animated || emoji.src.includes('.gif')
			? 'gif'
			: emoji.src.includes('.webp')
				? 'webp'
				: 'png'
	return downloadImageAction(() => ({
		url: emoji.src,
		fileName: `emoji-${emoji.id}.${extension}`,
		mimeType: `image/${extension}`,
	}))
}

export function downloadSticker(sticker: StickerNode) {
	return downloadImageAction(() => {
		const asset = getExpressionAsset(sticker, true)
		return {
			url: asset.url,
			fileName: `sticker-${sticker.id}.${asset.extension}`,
			mimeType: asset.mimeType,
		}
	})
}
