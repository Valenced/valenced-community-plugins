import { ActionSheetActionCreators } from '@valenced/discord/actions'
import { Stores } from '@valenced/discord/flux'
import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import type {
	ChannelSelectModule,
	ChannelStoreLike,
	MutualGroupDM,
	NavigationModule,
	RawRecipientLike,
	RelationshipStoreLike,
	UserStoreLike,
} from './types'

const GROUP_DM_TYPE = 3

function resolveUserDisplayName(
	id: string,
	rawMap: Map<string, RawRecipientLike>,
): string {
	const relStore = Stores.RelationshipStore as unknown as RelationshipStoreLike
	const nick = relStore.getNickname(id)
	if (nick) return nick

	const userStore = Stores.UserStore as unknown as UserStoreLike
	const user = userStore.getUser(id)
	if (user?.globalName) return user.globalName
	if (user?.username) return user.username

	const raw = rawMap.get(id)
	if (raw?.globalName) return raw.globalName
	if (raw?.global_name) return raw.global_name
	if (raw?.username) return raw.username
	return id
}

export function getCurrentUserId(): string | null {
	const userStore = Stores.UserStore as unknown as UserStoreLike
	return userStore.getCurrentUser()?.id ?? null
}

export function getMutualGroupDMs(
	targetUserId: string | null | undefined,
): MutualGroupDM[] {
	if (!targetUserId) return []
	const me = getCurrentUserId()
	if (me && targetUserId === me) return []

	const chStore = Stores.ChannelStore as unknown as ChannelStoreLike
	const channels = chStore.getSortedPrivateChannels()
	const results: MutualGroupDM[] = []

	for (const ch of channels) {
		if (!ch?.id || ch.type !== GROUP_DM_TYPE) continue

		const rawMap = new Map<string, RawRecipientLike>()
		const recipientIds = new Set<string>()

		if (Array.isArray(ch.recipients)) {
			for (const id of ch.recipients) {
				if (typeof id === 'string' && id) recipientIds.add(id)
			}
		}
		if (Array.isArray(ch.rawRecipients)) {
			for (const r of ch.rawRecipients) {
				if (r?.id) {
					recipientIds.add(r.id)
					rawMap.set(r.id, r)
				}
			}
		}

		if (!recipientIds.has(targetUserId)) continue

		const otherIds = [...recipientIds].filter(id => id !== me)
		const names = otherIds.map(id => resolveUserDisplayName(id, rawMap))
		const fallbackName = names.length > 0 ? names.join(', ') : 'Unnamed Group'
		const trimmedName = typeof ch.name === 'string' ? ch.name.trim() : ''

		const iconUrl =
			typeof ch.icon === 'string' && ch.icon
				? `https://cdn.discordapp.com/channel-icons/${ch.id}/${ch.icon}.png?size=64`
				: null

		const includesMe = me != null && recipientIds.has(me)
		const memberCount = includesMe ? recipientIds.size : recipientIds.size + 1

		results.push({
			id: ch.id,
			name: trimmedName || fallbackName,
			iconUrl,
			memberCount,
			memberNames: names.slice(0, 4).join(', '),
		})
	}

	return results
}

export function formatMutualGroupsLabel(count: number): string {
	return `${count} Mutual ${count === 1 ? 'Group' : 'Groups'}`
}

export function openGroupDM(channelId: string): void {
	ActionSheetActionCreators.hideAllActionSheets()

	setTimeout(() => {
		const [mod] = lookupModule(
			withProps<ChannelSelectModule>('selectPrivateChannel'),
		)
		if (mod) {
			mod.selectPrivateChannel(channelId)
			return
		}

		const [nav] = lookupModule(withProps<NavigationModule>('transitionTo'))
		nav!.transitionTo(`/channels/@me/${channelId}`)
	}, 60)
}
