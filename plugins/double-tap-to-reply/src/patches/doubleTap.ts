import { getStore } from '@valenced/discord/flux'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { after, instead } from '@valenced/patcher'
import { DEFAULT_SETTINGS } from '../types'
import type { JsonStorage } from '@valenced/json-storage'
import type { DoubleTapSettings } from '../types'

interface TapEvent {
	nativeEvent: { messageId: string }
}

interface MessagesHandlers {
	params: {
		getMessage(messageId: string): { author?: { id: string } } | undefined
	}
	handleDoubleTapMessage(event: TapEvent): void
	handleInitiateReply(event: TapEvent): void
	handleInitiateEdit(event: TapEvent): void
	isModalOrActionsheetObstructing(): boolean
}

interface UserStore {
	getCurrentUser(): { id: string } | undefined
}

export function patchDoubleTapToReply(
	storage: JsonStorage<DoubleTapSettings>,
	cleanup: (...callbacks: Array<() => void>) => void,
) {
	let userStore: UserStore | undefined
	cleanup(
		getStore<UserStore>('UserStore', store => {
			userStore = store
		}),
	)
	cleanup(
		getModules(
			withProps<{
				MessagesHandlers: new (...args: never[]) => MessagesHandlers
			}>('MessagesHandlers'),
			module => {
				cleanup(
					after(module, 'MessagesHandlers', handlers => {
						if (typeof handlers.handleDoubleTapMessage !== 'function')
							return handlers
						cleanup(
							instead(handlers, 'handleDoubleTapMessage', ([event]) => {
								const settings = storage.cache ?? DEFAULT_SETTINGS
								if (handlers.isModalOrActionsheetObstructing()) return
								if (settings.editOwnMessages) {
									const authorId = handlers.params.getMessage(
										event.nativeEvent.messageId,
									)?.author?.id
									if (
										authorId &&
										authorId === userStore?.getCurrentUser()?.id
									) {
										return handlers.handleInitiateEdit(event)
									}
								}
								return handlers.handleInitiateReply(event)
							}),
						)
						return handlers
					}),
				)
			},
			{ max: 1 },
		),
	)
}
