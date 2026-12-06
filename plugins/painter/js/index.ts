import * as chroma from 'chroma-js'
import { trackConsumer, untrackConsumer } from './consumers'
import * as discord from './discord'
import * as filters from './filters'
import * as finders from './finders'
import * as shapes from './shapes'
import Settings from './ui/Settings'

const colorLib = {
	chroma,
	discord,
	filters,
	finders,
	shapes,
}

// thank you deepseek for giving most of the lib really sloppy comments, i cba to comment all that
export default plugin({
	start({ decorate }) {
		decorate(plugin => {
			plugin.api.unscoped.color = colorLib
			trackConsumer(plugin.manifest)
		})
	},
	stop({ decorate }) {
		decorate(plugin => {
			//@ts-expect-error
			plugin.api.unscoped.color = undefined
			untrackConsumer(plugin.manifest.id)
		})
	},
	SettingsComponent: Settings,
})

export type ColorLibApi = typeof colorLib

export type { ColorInput, ElementFilter, ElementInfo } from './filters'
export type { FindElementsOptions } from './finders'
export type {
	RadiusKey,
	ShapePatchOptions,
	ShapeProfile,
	ShapeTransform,
} from './shapes'

declare module '@valenced/plugins/types' {
	interface UnscopedPluginApi {
		color: ColorLibApi
	}
}
