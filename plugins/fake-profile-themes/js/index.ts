import { after, instead } from '@valenced/patcher'
import { decode3y3, stripPreviewBio } from './lib/codec'
import {
	DISPLAY_PROFILE_FILTER_KEY,
	findDisplayProfile,
	profileBio,
	profileThemeColors,
	watchDisplayProfile,
} from './lib/profile'
import { DefaultSettings } from './lib/settings'
import SettingsComponent from './settings'
import type { ThemeColors } from './lib/codec'
import type { DisplayProfile, DisplayProfileModule } from './lib/profile'
import type { Settings } from './lib/settings'

const decoded = new Map<string, { bio: string; colors: ThemeColors | null }>()

function colorsFor(profile: DisplayProfile): ThemeColors | null {
	const bio = profileBio(profile)
	if (!bio) return null

	const key = profile.userId ?? bio
	const cached = decoded.get(key)
	if (cached?.bio === bio) return cached.colors

	const colors = decode3y3(bio)
	if (decoded.size > 512) decoded.clear()
	decoded.set(key, { bio, colors })
	return colors
}

function wrapGetter(
	prototype: object,
	key: string,
	factory: (this: DisplayProfile, original: () => unknown) => unknown,
): (() => void) | undefined {
	const descriptor = Object.getOwnPropertyDescriptor(prototype, key)
	if (!descriptor?.get || descriptor.configurable === false) return

	const original = descriptor.get
	const wrapped = function (this: DisplayProfile) {
		return factory.call(this, () => original.call(this))
	}

	Object.defineProperty(prototype, key, { ...descriptor, get: wrapped })

	return () => {
		// Another plugin may have wrapped it since; then leave it alone.
		if (Object.getOwnPropertyDescriptor(prototype, key)?.get === wrapped)
			Object.defineProperty(prototype, key, descriptor)
	}
}

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},

	start({ cleanup, jsonStorage, logger }) {
		const applyPatches = (found: DisplayProfileModule) => {
			const prototype = found.ctor.prototype
			const nitroFirst = () =>
				jsonStorage.cache?.nitroFirst ?? DefaultSettings.nitroFirst

			const patches: Array<() => unknown> = [
				instead(
					prototype,
					'getPreviewThemeColors',
					function (this: DisplayProfile, args, original) {
						const result = Reflect.apply(original, this, args) as
							| number[]
							| null
							| undefined

						// A pending edit is a preview of unsaved colours; leave it.
						if (args[0] != null) return result

						const colors = colorsFor(this)
						if (!colors) return result

						const real = profileThemeColors(this)
						if (nitroFirst() && (real?.[0] != null || real?.[1] != null))
							return result

						return [...colors]
					},
				),

				instead(
					prototype,
					'hasThemeColors',
					function (this: DisplayProfile, args, original) {
						return (
							Boolean(Reflect.apply(original, this, args)) ||
							Boolean(colorsFor(this))
						)
					},
				),

				after(prototype, 'getPreviewBio', result => stripPreviewBio(result)),
			]

			const primaryGetter = wrapGetter(
				prototype,
				'primaryColor',
				function (original) {
					const colors = colorsFor(this)
					if (!colors) return original()

					const real = profileThemeColors(this)
					if (nitroFirst() && (real?.[0] != null || real?.[1] != null))
						return original()

					return colors[0]
				},
			)
			if (primaryGetter) patches.push(primaryGetter)

			const customizationGetter = wrapGetter(
				prototype,
				'canUsePremiumProfileCustomization',
				function (original) {
					return colorsFor(this) ? true : original()
				},
			)
			if (customizationGetter) patches.push(customizationGetter)

			const editThemesGetter = wrapGetter(
				prototype,
				'canEditThemes',
				function (original) {
					return colorsFor(this) ? true : original()
				},
			)
			if (editThemesGetter) patches.push(editThemesGetter)

			cleanup(...(patches as Array<() => void>))

			logger.log(
				`Fake Profile Themes: patched DisplayProfile (module ${found.id}, matched by ${found.how}).`,
			)
		}

		const found = findDisplayProfile()
		if (found) {
			applyPatches(found)
			return
		}

		logger.log(
			`Fake Profile Themes: DisplayProfile is not loaded yet; waiting for ` +
				`filter "${DISPLAY_PROFILE_FILTER_KEY}" or withName("DisplayProfile").`,
		)
		cleanup(watchDisplayProfile(applyPatches))
	},

	stop() {
		decoded.clear()
	},

	SettingsComponent,
})
