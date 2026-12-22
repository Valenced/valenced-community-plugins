import { getAdmins } from './lib/api'
import { admins } from './lib/utils'
import patchContextMenu from './patches/patchContextMenu'
import patchProfile from './patches/patchProfile'
import patchSegmentedProfile from './patches/patchSegmentedProfile'
import patchServer from './patches/patchServer'
import patchSimplifiedProfile from './patches/patchSimplifiedProfile'
import SettingsComponent from './Settings'
import { DefaultSettings, setStorage } from './storage'
import type { Settings } from './storage'

export { admins }

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},
	async start({ cleanup, jsonStorage }) {
		setStorage(jsonStorage)
		await jsonStorage.get()

		patchProfile(cleanup)
		patchSimplifiedProfile(cleanup)
		patchServer(cleanup)
		patchContextMenu(cleanup)
		patchSegmentedProfile(cleanup)

		void getAdmins()
			.then(ids => admins.push(...ids))
			.catch(() => {})
	},
	SettingsComponent,
})
