import { Stores } from '@valenced/discord/flux'
import { getModules } from '@valenced/modules/finders'
import { withName } from '@valenced/modules/finders/filters'
import { after } from '@valenced/patcher'
import { processColor } from 'react-native'
import { colorRow } from './colors'
import type { DiscordModules } from '@valenced/discord/types'
import type { Row } from './colors'

interface RowManager {
	prototype: { generate(input: unknown): Row }
}

function resolve(hex: string) {
	const value = processColor(hex)
	return typeof value === 'number' ? value : null
}

export default plugin({
	start({ cleanup }) {
		cleanup(
			getModules(withName<RowManager>('RowManager'), ({ prototype }) => {
				cleanup(
					after(prototype, 'generate', row => {
						const theme = Stores.ThemeStore as DiscordModules.Flux.Store<{
							theme: string
						}>
						return colorRow(row, theme?.theme === 'light', resolve)
					}),
				)
			}),
		)
	},
})
