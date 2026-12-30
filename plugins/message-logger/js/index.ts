import { getModules } from '@valenced/modules/finders'
import { withName } from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import { getErrorStack } from '@valenced/utils/error'
import { patchChannelActionSheet, patchMessageActionSheet } from './actionsheet'
import { interceptMessages, resetLogs } from './logger'
import { clearDimmed } from './native'
import { styleRow } from './rows'
import SettingsComponent from './settings'
import { DefaultSettings } from './shared'
import type { GenerateArgs, RowManager } from './rows'
import type { Settings } from './shared'

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: { load: true, default: DefaultSettings },
	start({ cleanup, jsonStorage: storage, plugin }) {
		const readSettings = () => {
			const { ignoredUsers, ...settings } = {
				...DefaultSettings,
				...(storage.cache as Partial<Settings> | undefined),
			}
			return {
				...settings,
				ignoredUsers: new Set(ignoredUsers.split(/[,\s]+/).filter(Boolean)),
			}
		}
		let settings = readSettings()

		cleanup(
			storage.subscribe(() => {
				settings = readSettings()
			}),
			...interceptMessages(() => settings),
			() => {
				resetLogs()
				clearDimmed()
			},
			patchMessageActionSheet(e =>
				plugin.reportError(
					`Failed to add message actions: ${getErrorStack(e)}`,
				),
			),
			patchChannelActionSheet(e =>
				plugin.reportError(
					`Failed to add channel actions: ${getErrorStack(e)}`,
				),
			),
			// modules/messages/native/renderer/RowGenerator.tsx
			getModules(
				withName<{ prototype: RowManager }>('RowManager'),
				({ prototype }) => {
					cleanup(
						instead(prototype, 'generate', function (args, original) {
							const row = original.apply(this, args)

							try {
								styleRow(row, args[0], (args: GenerateArgs) =>
									original.call(this, args),
								)
							} catch (e) {
								plugin.reportError(
									`Failed to style logged message: ${getErrorStack(e)}`,
								)
							}

							return row
						}),
					)
				},
			),
		)
	},
	SettingsComponent,
})
