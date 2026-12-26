import { modules } from '../common'
import { StickerFormat } from '../types'
import type { StickerNode } from '../types'

const extensionByFormat: Record<number, string> = {
	[StickerFormat.PNG]: 'png',
	[StickerFormat.APNG]: 'apng',
	[StickerFormat.GIF]: 'gif',
}

const mimeByExtension: Record<string, string> = {
	png: 'image/png',
	apng: 'image/png',
	gif: 'image/gif',
	webp: 'image/webp',
}

export function getExpressionAsset(sticker: StickerNode, preferWebP = false) {
	const url = modules.stickerUtils?.getStickerAssetUrl(sticker, {
		isPreview: false,
	})
	if (!url) throw new Error('Unsupported sticker asset.')
	const webp =
		preferWebP &&
		sticker.format_type === StickerFormat.PNG &&
		/\.webp(?=\?|$)/i.test(url)
	const extension = webp ? 'webp' : extensionByFormat[sticker.format_type]
	if (!extension) throw new Error('Unsupported sticker asset.')

	return {
		url: webp
			? url
			: url.replace(/\.webp(?=\?|$)/i, extension === 'gif' ? '.gif' : '.png'),
		extension,
		mimeType: mimeByExtension[extension]!,
	}
}
