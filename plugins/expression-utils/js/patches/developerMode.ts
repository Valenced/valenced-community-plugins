import {
	lookupModuleWithImportedPath,
	waitForModuleWithImportedPath,
} from '@valenced/discord/utils/modules/finders'

interface DeveloperModeSetting {
	getSetting(): boolean | undefined
	useSetting(): boolean | undefined
}

interface UserSettingsModule {
	DeveloperMode?: DeveloperModeSetting
	default?: { DeveloperMode?: DeveloperModeSetting }
}

type AddCleanup = (cleanup: () => void) => void

const USER_SETTINGS_PATH = 'modules/user_settings/UserSettings.tsx'

let setting: DeveloperModeSetting | undefined
let originalUseSetting: DeveloperModeSetting['useSetting'] | undefined
let sheetRenders = 0

// Discord gates the sticker/emoji overflow menus behind Developer Mode. Instead
// of flipping the account setting (which would unlock it everywhere), force
// useSetting() to report true only while those sheets render. getSetting() —
// used by message actions like Clone / Copy markdown — is left untouched.
export function installDeveloperModePatch(addCleanup: AddCleanup) {
	const apply = (exports: UserSettingsModule) => {
		const target = exports.DeveloperMode ?? exports.default?.DeveloperMode
		if (setting || !target || typeof target.useSetting !== 'function') return
		const original = target.useSetting
		setting = target
		originalUseSetting = original
		target.useSetting = () => {
			const value = original()
			return sheetRenders > 0 ? true : value
		}
	}

	const [initialized] =
		lookupModuleWithImportedPath<UserSettingsModule>(USER_SETTINGS_PATH)
	if (initialized) apply(initialized)
	addCleanup(waitForModuleWithImportedPath(USER_SETTINGS_PATH, apply))
	addCleanup(() => {
		if (setting && originalUseSetting) setting.useSetting = originalUseSetting
		setting = undefined
		originalUseSetting = undefined
	})
}

// Runs `render` with DeveloperMode.useSetting() forced to true, so the sticker
// and emoji sheets see Developer Mode as enabled while they render.
export function withDeveloperMode<T>(render: () => T): T {
	sheetRenders++
	try {
		return render()
	} finally {
		sheetRenders--
	}
}
