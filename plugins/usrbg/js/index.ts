import { instead } from '@valenced/patcher'
import { bannerFor, loadUsrbg, stopUsrbg } from './lib/cache'
import {
	DISPLAY_PROFILE_FILTER_KEY,
	findDisplayProfile,
	watchDisplayProfile,
} from './lib/profile'
import { DefaultSettings } from './lib/settings'
import SettingsComponent from './settings'
import type { DisplayProfile, DisplayProfileModule } from './lib/profile'
import type { Settings } from './lib/settings'

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},

	start({ cleanup, jsonStorage, logger }) {
		const nitroFirst = () =>
			jsonStorage.cache?.nitroFirst ?? DefaultSettings.nitroFirst
		const currentSettings = () =>
			(jsonStorage.cache as Settings | undefined) ?? DefaultSettings
		const log = (message: string, error?: unknown) => {
			if (error) logger.warn(`USRBG: ${message}`, error)
			else logger.log(`USRBG: ${message}`)
		}

		void loadUsrbg(currentSettings(), log)

		const applyPatches = (found: DisplayProfileModule) => {
			const prototype = found.ctor.prototype
			const patches: Array<() => unknown> = [
				instead(
					prototype,
					'getBannerURL',
					function (this: DisplayProfile, args, original) {
						const result = Reflect.apply(original, this, args) as
							| string
							| null
							| undefined
						const banner = bannerFor(this.userId)
						if (!banner) return result
						if (result && nitroFirst()) return result
						return banner
					},
				),
			]

			if (typeof prototype.hasPremiumCustomization === 'function')
				patches.push(
					instead(
						prototype,
						'hasPremiumCustomization',
						function (this: DisplayProfile, args, original) {
							return (
								Boolean(Reflect.apply(original, this, args)) ||
								Boolean(bannerFor(this.userId))
							)
						},
					),
				)

			cleanup(...(patches as Array<() => void>))

			logger.log(
				`USRBG: patched DisplayProfile (module ${found.id}, matched by ${found.how}).`,
			)
		}

		const found = findDisplayProfile()
		if (found) {
			applyPatches(found)
			return
		}

		logger.log(
			`USRBG: DisplayProfile is not loaded yet; waiting for filter ` +
				`"${DISPLAY_PROFILE_FILTER_KEY}" or withName("DisplayProfile").`,
		)
		cleanup(watchDisplayProfile(applyPatches))
	},

	stop() {
		stopUsrbg()
	},

	SettingsComponent,
})
