import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { Clipboard } from '@valenced/externals/react-native-clipboard'
import {
	callNativeMethod,
	callNativeMethodSync,
} from '@valenced/modules/native'
import { useEffect, useRef, useState } from 'react'
import { Alert, Platform, TurboModuleRegistry } from 'react-native'
import { mediaFile, upload } from './upload'
import type { TurboModule } from 'react-native'
import type { Selection } from './upload'

interface Picker extends TurboModule {
	openPicker(options: object): Promise<Selection>
}

declare module '@valenced/modules/native' {
	interface NativeMethods {
		'hawkff.catbox.pick': [[], Selection | null]
		'hawkff.catbox.release': [[handle: string], null]
	}
}

function confirmUpload(file: Selection) {
	return new Promise<boolean>(resolve =>
		Alert.alert(
			'Upload to Catbox?',
			`${file.filename || file.path.split('/').pop()} · ${file.size.toLocaleString()} bytes\n\nAnyone with the link can see this file and its metadata. Anonymous uploads may be permanent. Never upload secrets or backups.`,
			[
				{ text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
				{ text: 'Upload', onPress: () => resolve(true) },
			],
			{ cancelable: true, onDismiss: () => resolve(false) },
		),
	)
}

const { Text, Button } = Design
const active = new Set<AbortController>()

async function pickFile(media: boolean) {
	if (!media) return callNativeMethod('hawkff.catbox.pick', [])
	const picker = TurboModuleRegistry.get<Picker>('RNCImageCropPicker')
	if (!picker) throw new Error('Media picker unavailable')
	return picker.openPicker({
		mediaType: 'any',
		multiple: false,
		cropping: false,
	})
}

export default plugin({
	// A plugin without start can finish before the settings route listener exists.
	start({ cleanup, plugin }) {
		if (Platform.OS !== 'android') {
			plugin.reportError('Catbox needs the Android file picker.')
			plugin.disable()
			return
		}
		cleanup(() => {
			for (const task of active) task.abort()
			active.clear()
		})
	},
	SettingsComponent() {
		const [busy, setBusy] = useState(false)
		const [percent, setPercent] = useState<number>()
		const pending = useRef<AbortController | null>(null)
		const mounted = useRef(true)
		useEffect(() => {
			mounted.current = true
			return () => {
				mounted.current = false
				pending.current?.abort()
			}
		}, [])
		const pick = async (media: boolean) => {
			if (pending.current) return
			const task = new AbortController()
			pending.current = task
			active.add(task)
			setBusy(true)
			let file: Selection | null = null
			let sending = false
			try {
				file = await pickFile(media)
				if (!file || task.signal.aborted) return
				const chosen = file
				if (!mediaFile(file))
					return Alert.alert(
						'Unsupported file',
						'Choose a nonempty file up to 200 MB. Key files and backups are excluded.',
					)
				const link = await upload(
					file,
					async () => {
						const approved = await confirmUpload(chosen)
						if (approved && !task.signal.aborted) {
							sending = true
							setPercent(0)
						}
						return approved
					},
					task.signal,
					value => {
						if (!task.signal.aborted) setPercent(value)
					},
				)
				if (!link || task.signal.aborted) return
				Clipboard.setString(link)
				Alert.alert('Public link copied', link)
			} catch (error) {
				if (
					!task.signal.aborted &&
					!['E_PICKER_CANCELLED', 'OPERATION_CANCELED'].includes(
						(error as { code?: string })?.code ?? '',
					)
				)
					Alert.alert(
						sending ? 'Upload failed' : 'Could not open the file',
						sending
							? 'Check the connection and Catbox file restrictions.'
							: 'Choose an allowed file or update the mobile loader.',
					)
			} finally {
				if (file?.handle) {
					try {
						callNativeMethodSync('hawkff.catbox.release', [file.handle])
					} catch {
						/* The native picker also cleans up on shutdown. */
					}
				}
				pending.current = null
				active.delete(task)
				if (mounted.current) {
					setPercent(undefined)
					setBusy(false)
				}
			}
		}
		return (
			<Page spacing={16}>
				<Text variant="body-md/normal">
					Select a file up to 200 MB. Uploading is public and requires
					confirmation. The link goes to your clipboard, not the chat.
				</Text>
				<Button
					text="Choose file"
					variant="primary"
					disabled={busy}
					onPress={() => pick(false)}
				/>
				<Button
					text="Choose photo or video"
					variant="secondary"
					disabled={busy}
					onPress={() => pick(true)}
				/>
				{percent !== undefined && (
					<>
						<Text variant="body-sm/medium">
							{percent === 100
								? 'Waiting for Catbox…'
								: `Uploading · ${percent}%`}
						</Text>
						<Button
							text="Cancel upload"
							variant="secondary"
							onPress={() => pending.current?.abort()}
						/>
					</>
				)}
			</Page>
		)
	},
})
