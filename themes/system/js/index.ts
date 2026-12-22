/// <reference types="@valenced/themes-api" />

const BUILT_IN_GROUP = 'builtin'
const SYSTEM_PACK = 'system'

export default plugin({
	start({ themes }) {
		themes.registerGroup(BUILT_IN_GROUP, {
			name: 'Built-in',
		})

		themes.registerEmojiPack(BUILT_IN_GROUP, SYSTEM_PACK, {
			name: 'System',
			font: 'system',
		})

		const families: Record<string, 'system-ui'> = {}
		for (const style of ['Normal', 'Medium', 'Semibold', 'Bold', 'ExtraBold'])
			families[`ggsans-${style}`] = 'system-ui'

		themes.registerFontPack(BUILT_IN_GROUP, SYSTEM_PACK, {
			name: 'System',
			families,
		})
	},
})
