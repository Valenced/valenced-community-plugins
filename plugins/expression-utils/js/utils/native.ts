import { callNativeMethod } from '@valenced/modules/native'

/** Android only: copies image data through a temporary app-private content URI. */
export function copyImage(base64: string, mimeType: string, fileName: string) {
	return callNativeMethod('dev.zaveqo.expression-utils.copyImage', [
		base64,
		mimeType,
		fileName,
	])
}

/** Android only: saves image data into Downloads using MediaStore. */
export function downloadImage(
	base64: string,
	mimeType: string,
	fileName: string,
) {
	return callNativeMethod('dev.zaveqo.expression-utils.downloadImage', [
		base64,
		mimeType,
		fileName,
	])
}

declare module '@valenced/modules/native' {
	interface NativeMethods {
		'dev.zaveqo.expression-utils.copyImage': [
			[base64: string, mimeType: string, fileName: string],
			{ uri: string; bytes: number },
		]
		'dev.zaveqo.expression-utils.downloadImage': [
			[base64: string, mimeType: string, fileName: string],
			{ uri: string; bytes: number },
		]
	}
}
