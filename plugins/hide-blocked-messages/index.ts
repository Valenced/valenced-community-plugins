import { onFluxEventDispatched, Stores } from '@valenced/discord/flux'
import { JsonStorageUpdateMode } from '@valenced/json-storage'
import { getModules } from '@valenced/modules/finders'
import { withName } from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import SettingsComponent from './settings'
import type { DiscordModules } from '@valenced/discord/types'

export interface Settings {
	blocked: boolean
	ignored: boolean
	replies: boolean
	typing: boolean
}

interface BasicUser {
	id: string
}

interface BasicMessage {
	id: string
	authorId?: string
	channelId: string
	referencedMessage?: {
		state: number
		message?: BasicMessage
	}
}

interface MessageRow {
	type: number
	content?: MessageRow[]
	message?: BasicMessage
}

interface MessageStoreMessage {
	// Webhooks have no author
	author?: BasicUser
	messageReference?: {
		message_id: string
	}
}

interface ChatManager {
	prototype: {
		createRow(row: MessageRow): void
	}
}

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: {
			blocked: true,
			ignored: true,
			replies: false,
			typing: true,
		},
	},
	start({ cleanup, jsonStorage: storage, plugin }) {
		const canHide = (userId?: string) => {
			if (!userId) return false

			const RelationshipStore =
				Stores.RelationshipStore as DiscordModules.Flux.Store<{
					isIgnored(userId: string): boolean
					isBlocked(userId: string): boolean
				}>

			const { blocked, ignored } = storage.cache!

			return (
				(blocked && RelationshipStore.isBlocked(userId)) ||
				(ignored && RelationshipStore.isIgnored(userId))
			)
		}

		function patchChatManager(ChatManager: ChatManager) {
			const MessageStore = Stores.MessageStore as DiscordModules.Flux.Store<{
				getMessage(
					channelId: string,
					messageId: string,
				): MessageStoreMessage | undefined
			}>

			// Doesn't need cleanup because we need to restart the plugin to apply changes anyway
			instead(ChatManager.prototype, 'createRow', function (args, orig) {
				const [{ type, message, content }] = args

				switch (type) {
					// Normal message row (has row.message)
					case 1: {
						if (!message) break
						// Do some checking so we don't hide false positives
						const { channelId, id, referencedMessage } = message

						if (!storage.cache!.replies) break

						// The referenced message is loaded (0 = loaded, 1 = not loaded, 2 = deleted),
						// so the row already knows who wrote it
						if (
							referencedMessage?.state === 0 &&
							canHide(referencedMessage.message?.authorId)
						)
							return

						if (
							// The referenced message is not loaded
							referencedMessage?.state === 1
						) {
							const referenceData = MessageStore.getMessage(
								channelId,
								id,
							)?.messageReference

							if (!referenceData) break

							const reference = MessageStore.getMessage(
								channelId,
								// referenceId
								referenceData.message_id,
							)

							if (reference?.author && canHide(reference.author.id)) return
						}

						break
					}
					// Blocked/Ignored row (2 = blocked, 6 = ignored)
					// Doesn't have row.message, but has content
					case 2:
					case 6: {
						// Why does this work?
						// - The generated row is either a blocked or ignored row, and will always have a message
						// - If they stack (2+ ignored/blocked messages), the row is of the same type, so we can just check the first message
						// - We already know that this user is blocked or ignored,
						//   so this is just a logic to avoid hiding the row if the user turns the respective setting off
						if (canHide(content![0]?.message?.authorId)) return
					}
				}

				return Reflect.apply(orig, this, args)
			})
		}

		cleanup(
			getModules(withName<ChatManager>('ChatManager'), patchChatManager),
			// Drop typing events from blocked or ignored users, so they never show as typing
			onFluxEventDispatched<{ userId?: string }>('TYPING_START', payload =>
				storage.cache!.typing !== false && canHide(payload.userId)
					? undefined
					: payload,
			),
			// If settings change, mark plugin as needing reload to apply changes
			// We can potentially try to regenerate the rows, but that would be more complex, and probably not worth it
			storage.subscribe((_, mode) => {
				if (mode === JsonStorageUpdateMode.Load) return
				plugin.requireReload()
			}),
		)
	},
	stop({ plugin }) {
		plugin.requireReload()
	},
	SettingsComponent,
})
