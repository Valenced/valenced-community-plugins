import { AlertActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { getNativeModule } from '@valenced/modules/native'
import { instead } from '@valenced/patcher'
import { ReactNative } from '@valenced/react'
import { noop } from '@valenced/utils/callback'

const { AlertActionButton, AlertModal } = Design
const { Platform } = ReactNative

// getNativeModule throws for missing modules, and names differ between Discord versions
function findNativeModule<T>(...names: string[]) {
	for (const name of names)
		try {
			return getNativeModule<T>(name)
		} catch {}
}

export default plugin({
	start({ cleanup, plugin }) {
		if (Platform.OS !== 'android') {
			AlertActionCreators.openAlert(
				'mxtiy.audiofix.unsupported-platform',
				<AlertModal
					title="Bluetooth Audio Fix"
					content="This plugin only works on Android."
					actions={<AlertActionButton variant="primary" text="Got it" />}
				/>,
			)
			plugin.disable()
			return
		}

		if (plugin.startedLate) {
			plugin.requireReload()
			return
		}

		const audioManager = findNativeModule<{
			setCommunicationModeOn(on: boolean): void
		}>('NativeAudioManagerModule', 'RTNAudioManager')
		if (!audioManager) {
			plugin.reportError('AudioManager module not found')
			plugin.disable()
			return
		}

		cleanup(instead(audioManager, 'setCommunicationModeOn', noop))

		// Turns the screen off when something is near it, as if on the earpiece
		const proximitySensor = findNativeModule<{
			setProximityMonitoringEnabled(enabled: boolean): void
		}>('NativeProximitySensorManagerModule')
		if (proximitySensor)
			cleanup(instead(proximitySensor, 'setProximityMonitoringEnabled', noop))
	},
})
