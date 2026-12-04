import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { Platform } from 'react-native'
import { patchAccounts, unpatchAccounts } from './experiments/account-switcher'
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

		if (settings.accountSwitcher) patchAccounts()
		applyExperiments(settings)
		cleanup(jsonStorage.subscribe(applyExperiments))

		decorate(target => {
			target.api.unscoped.experiments = experimentLib
		})
	},

	async stop() {
		unpatchAccounts()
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
