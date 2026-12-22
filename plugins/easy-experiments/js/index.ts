import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { Platform } from 'react-native'
import { patchAccounts } from './experiments/account-switcher'
import SettingsComponent from './settings'
import { DefaultSettings } from './shared'
import type { PluginSettings } from './shared'

const experimentLib = {
	overrideExperiment,
}

export default plugin<{ jsonStorage: PluginSettings }>({
	jsonStorage: { load: true, default: DefaultSettings },

	async start({ cleanup, jsonStorage, decorate }) {
		const settings = { ...DefaultSettings, ...jsonStorage.cache }

		let unpatchAccounts: (() => void) | undefined
		const apply = (update: Partial<PluginSettings>) => {
			Object.assign(settings, update)

			if ('accountSwitcher' in update || 'accountSwitcherNotifs' in update) {
				unpatchAccounts?.()
				unpatchAccounts = settings.accountSwitcher
					? patchAccounts(settings.accountSwitcherNotifs)
					: undefined
			}

			applyExperiments(update)
		}

		apply(settings)
		cleanup(jsonStorage.subscribe(apply), () => unpatchAccounts?.())

		decorate(target => {
			target.api.unscoped.experiments = experimentLib
		})
	},

	async stop() {
		applyExperiments({
			animatedKeyboard: false,
			reactCompiler: false,
			fastimage: false,
		})
	},

	SettingsComponent,
})

function applyExperiments({
	animatedKeyboard,
	fastimage,
	reactCompiler,
}: Partial<PluginSettings>) {
	if (animatedKeyboard !== undefined && Platform.OS === 'android') {
		overrideExperiment(
			'2025-08-animated-keyboard-android',
			animatedKeyboard ? 1 : null,
		)
	}
	if (fastimage !== undefined && Platform.OS === 'android') {
		overrideExperiment('2026-10-android-fastimage-apng', fastimage ? 1 : null)
	}
	if (reactCompiler !== undefined) {
		overrideExperiment(
			'2026-09-react-compiler-mobile',
			reactCompiler ? 1 : null,
		)
	}
}

export function overrideExperiment(
	experiment: string,
	override: number | null,
) {
	getModules(withProps('overrideBucket'), exports => {
		exports.overrideBucket('apex', experiment, override)
	})
}

declare module '@valenced/plugins/types' {
	interface UnscopedPluginApi {
		experiments: typeof experimentLib
	}
}
