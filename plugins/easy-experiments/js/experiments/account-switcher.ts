import { getStore } from '@valenced/discord/flux'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { after } from '@valenced/patcher'

const NotificationsKey = 'canUseMultiAccountNotifications'

// this isnt really an experiment since they removed it
export function patchAccounts(notifications: boolean) {
	const patches: (() => void)[] = []

	patches.push(
		getModules(withProps('getCanUseMultiAccountMobile'), exports => {
			patches.push(after(exports, 'getCanUseMultiAccountMobile', () => true))
		}),
	)

	patches.push(
		getStore('MultiAccountStore', store => {
			// Discord's getter, on the prototype, is true whenever the switcher is on
			Object.defineProperty(store, NotificationsKey, {
				get: () => notifications,
				configurable: true,
			})
			patches.push(() => {
				Reflect.deleteProperty(store, NotificationsKey)
			})
		}),
	)

	return () => {
		for (const unpatch of patches) unpatch()
	}
}
