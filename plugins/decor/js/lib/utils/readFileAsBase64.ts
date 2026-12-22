import { FileModule } from '@valenced/discord/native'

export default function readFileAsBase64(file: string) {
	if (file.startsWith('file://')) file = file.slice(7)
	return FileModule.readFile(file, 'base64')
}
