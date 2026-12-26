import { Clipboard } from '@valenced/externals/react-native-clipboard'
import { Share } from 'react-native'
import { modules } from '../common'

function canonicalName(requestedName: string, mimeType: string): string {
	const extension = mimeType === 'image/jpeg' ? 'jpg' : mimeType.split('/')[1]
	const dot = requestedName.lastIndexOf('.')
	const base = dot > 0 ? requestedName.slice(0, dot) : requestedName
	return `${base}.${extension}`
}

// pasteboard can hold animated images but Clipboard.setImage cant copy them as animated
export async function copyImageIos(base64: string): Promise<void> {
	Clipboard.setImage(base64)
}

// Share sheet for a js only route to download Photos on ios
export async function downloadImageIos(
	base64: string,
	mimeType: string,
	fileName: string,
): Promise<void> {
	const fileManager = modules.fileManagerUtils
	if (!fileManager) throw new Error('Discord file manager is unavailable')

	const path = `expression-utils/${canonicalName(fileName, mimeType)}`
	const uri = await fileManager.writeFile('cache', path, base64, 'base64')
	const fileUri = uri.startsWith('file://') ? uri : `file://${uri}`

	try {
		await Share.share({ url: fileUri })
	} finally {
		await fileManager.removeFile('cache', path)
	}
}
