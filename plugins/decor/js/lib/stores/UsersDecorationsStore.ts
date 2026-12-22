/*
 * Vencord, a Discord client mod
 * Copyright (c) 2023 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { onFluxEventDispatched, Stores } from '@valenced/discord/flux'
import { debounce } from '@valenced/utils/callback'
import { create } from 'zustand'
import { getUsersDecorations } from '../api'
import type { DiscordModules } from '@valenced/discord/types'

interface UsersDecorationsState {
	usersDecorations: Map<string, string | null>
	fetchQueue: Set<string>
	bulkFetch: () => Promise<void>
	fetch: (userId: string, force?: boolean) => Promise<void>
	fetchMany: (userIds: string[]) => Promise<void>
	get: (userId: string) => string | null | undefined
	has: (userId: string) => boolean
	set: (userId: string, decoration: string | null) => void
	clear: () => void
}

const getUserStore = () =>
	Stores.UserStore as DiscordModules.Flux.Store<{
		getCurrentUser(): { id: string } | undefined
	}>

const getSelectedChannelStore = () =>
	Stores.SelectedChannelStore as DiscordModules.Flux.Store<{
		getChannelId(): string | undefined
	}>

export const useUsersDecorationsStore = create<UsersDecorationsState>()(
	(set, get) => ({
		usersDecorations: new Map(),
		fetchQueue: new Set(),
		bulkFetch: debounce(async () => {
			const { fetchQueue, usersDecorations } = get()

			set({ fetchQueue: new Set() })

			const fetchIds = Array.from(fetchQueue)
			if (fetchIds.length === 0) return
			const fetchedUsersDecorations = await getUsersDecorations(fetchIds)

			const newUsersDecorations = new Map(usersDecorations)

			for (const [userId, decoration] of Object.entries(
				fetchedUsersDecorations,
			)) {
				newUsersDecorations.set(userId, decoration)
			}

			for (const fetchedId of fetchIds) {
				if (!newUsersDecorations.has(fetchedId))
					newUsersDecorations.set(fetchedId, null)
			}

			set({ usersDecorations: newUsersDecorations })
		}, 0) as () => Promise<void>,
		async fetch(userId: string, force = false) {
			const { usersDecorations, fetchQueue, bulkFetch } = get()

			if (!force && usersDecorations.has(userId)) return

			set({ fetchQueue: new Set(fetchQueue).add(userId) })
			void bulkFetch()
		},
		async fetchMany(userIds) {
			if (!userIds.length) return
			const { usersDecorations, fetchQueue, bulkFetch } = get()

			const newFetchQueue = new Set(fetchQueue)
			for (const userId of userIds) {
				if (!usersDecorations.has(userId)) newFetchQueue.add(userId)
			}

			set({ fetchQueue: newFetchQueue })
			void bulkFetch()
		},
		get(userId: string) {
			return get().usersDecorations.get(userId)
		},
		has(userId: string) {
			return get().usersDecorations.has(userId)
		},
		set(userId: string, decoration: string | null) {
			const { usersDecorations } = get()
			const newUsersDecorations = new Map(usersDecorations)

			newUsersDecorations.set(userId, decoration)
			set({ usersDecorations: newUsersDecorations })
		},
		clear() {
			set({ usersDecorations: new Map(), fetchQueue: new Set() })
		},
	}),
)

export const subscriptions = [
	onFluxEventDispatched('LOAD_MESSAGES_SUCCESS', payload => {
		useUsersDecorationsStore
			.getState()
			.fetchMany(payload.messages.map((m: any) => m.author.id))
		return payload
	}),
	onFluxEventDispatched('CONNECTION_OPEN', payload => {
		const user = getUserStore().getCurrentUser()
		if (user) void useUsersDecorationsStore.getState().fetch(user.id, true)
		return payload
	}),
	onFluxEventDispatched('MESSAGE_CREATE', payload => {
		const channelId = getSelectedChannelStore().getChannelId()
		if (payload.channelId === channelId) {
			void useUsersDecorationsStore.getState().fetch(payload.message.author.id)
		}
		return payload
	}),
	onFluxEventDispatched('TYPING_START', payload => {
		const channelId = getSelectedChannelStore().getChannelId()
		if (payload.channelId === channelId) {
			void useUsersDecorationsStore.getState().fetch(payload.userId)
		}
		return payload
	}),
]
