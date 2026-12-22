/// <reference types="@valenced/themes-api" />

const SYSTEM_GROUP = 'system'
const SYSTEM_PACK = 'system'

export default plugin({
	preInit({ themes }) {
		themes.registerGroup(SYSTEM_GROUP, {
			name: 'From your system',
		})

		themes.registerEmojiPack(SYSTEM_GROUP, SYSTEM_PACK, {
			name: 'System',
			font: 'system',
		})

		const families: Record<string, 'system-ui'> = {}
		for (const style of ['Normal', 'Medium', 'Semibold', 'Bold', 'ExtraBold'])
			families[`ggsans-${style}`] = 'system-ui'

		themes.registerFontPack(SYSTEM_GROUP, SYSTEM_PACK, {
			name: 'System',
			families,
		})
	},
})
