/// <reference types="@valenced/themes-api" />

import {
	JsonStorageUpdateMode,
	pluginStoragePathFor,
} from '@valenced/json-storage'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { readFileSync } from '@valenced/modules/native/fs'
import { AppState } from 'react-native'
import { materialColorsOf } from './colors'
import { readPalette } from './native'
import { paletteOf } from './seed'
import SettingsComponent from './settings'
import { DefaultSettings } from './shared'
import type { SemanticDefinitions } from './colors'
import type { Palette } from './native'
import type { Settings } from './shared'

interface TokensModule {
	RawColor: Record<string, string>
	SemanticColor: SemanticDefinitions
}

let settings = DefaultSettings
let palette: Palette
let register: (() => void) | undefined

// Colors are picked before plugin storage loads
function readSettings(id: string): Settings {
	try {
		return {
			...DefaultSettings,
			...JSON.parse(readFileSync(pluginStoragePathFor(id))),
		}
	} catch {
		return DefaultSettings
	}
}

function paletteFor({ source, seed, style }: Settings) {
	// Falls back to the custom color without system colors
	const system = source === 'system' ? readPalette() : null
	if (system && style === 'system') return system

	return paletteOf(
		system?.seed ?? seed,
		style === 'system' ? 'tonalSpot' : style,
	)
}

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: { load: true, default: DefaultSettings },
	preInit({ cleanup, plugin, themes }) {
		settings = readSettings(plugin.manifest.id)
		palette = paletteFor(settings)

		themes.registerGroup('material-you', {
			name: 'Material You',
			description: 'Colors from your wallpaper or a color you pick.',
		})

		cleanup(
			() => {
				register = undefined
			},
			// discord_common/js/packages/tokens/native.tsx
			getModules(
				withProps<TokensModule>('RawColor', 'SemanticColor'),
				tokens => {
					register = () =>
						themes.registerTheme('material-you', 'system', {
							name: 'Dynamic colors',
							getColors: discord =>
								materialColorsOf(
									palette,
									discord.raw,
									tokens.SemanticColor,
									settings.saturation,
								),
						})

					register()
				},
				{ cached: true },
			),
		)
	},
	start({ cleanup, jsonStorage }) {
		cleanup(
			jsonStorage.subscribe((update, mode) => {
				if (mode === JsonStorageUpdateMode.Load) return

				settings = { ...settings, ...update }
				if ('source' in update || 'seed' in update || 'style' in update)
					palette = paletteFor(settings)
				register?.()
			}),
		)

		// System color changes recreate the activity
		const subscription = AppState.addEventListener('change', state => {
			if (state !== 'active' || !register || settings.source !== 'system')
				return

			const next = paletteFor(settings)
			if (JSON.stringify(next) === JSON.stringify(palette)) return

			palette = next
			register()
		})

		cleanup(() => subscription.remove())
	},
	SettingsComponent,
})
