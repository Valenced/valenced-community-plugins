const MAX_IMAGE_BYTES = 50 * 1024 * 1024
const SUPPORTED_IMAGE_MIME_TYPES = new Set([
	'image/png',
	'image/apng',
	'image/gif',
	'image/jpeg',
	'image/webp',
])

export interface ImageData {
	base64: string
	mimeType: string
}

function blobToBase64(blob: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader()
		reader.onload = () => {
			const result = reader.result
			if (typeof result !== 'string') {
				reject(new Error('Could not read image bytes'))
				return
			}
			const separator = result.indexOf(',')
			resolve(separator === -1 ? result : result.slice(separator + 1))
		}
		reader.onerror = () =>
			reject(reader.error ?? new Error('Could not read image bytes'))
		reader.readAsDataURL(blob)
	})
}

export async function fetchImageAsBase64(
	url: string,
	fallbackMimeType = 'image/png',
): Promise<ImageData> {
	if (new URL(url).protocol !== 'https:') {
		throw new Error('Only HTTPS image URLs are supported')
	}
	const response = await fetch(url)
	if (!response.ok) {
		throw new Error(`Image download failed (HTTP ${response.status})`)
	}
	if (response.url && new URL(response.url).protocol !== 'https:') {
		throw new Error('Image URL redirected to an insecure connection')
	}
	const blob = await response.blob()
	if (blob.size > MAX_IMAGE_BYTES) {
		throw new Error('Image exceeds the 50 MB limit')
	}
	const header = response.headers?.get?.('content-type')
	const responseMimeType = header?.split(';')[0]?.trim()?.toLowerCase()
	const mimeType = responseMimeType || fallbackMimeType
	if (!SUPPORTED_IMAGE_MIME_TYPES.has(mimeType)) {
		throw new Error('Unsupported image type')
	}
	if (blob.size === 0) throw new Error('Downloaded image is empty')
	return { base64: await blobToBase64(blob), mimeType }
}
