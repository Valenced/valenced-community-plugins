export interface PluginSettings {
	accountSwitcher: boolean
	accountSwitcherNotifs: boolean
	animatedKeyboard: boolean
	fastimage: boolean
	reactCompiler: boolean
}

export const DefaultSettings: PluginSettings = {
	accountSwitcher: true,
	accountSwitcherNotifs: true,
	animatedKeyboard: true,
	fastimage: true,
	reactCompiler: true,
}
