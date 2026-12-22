import { Dispatcher } from '@valenced/discord/common/flux'
import { onFluxEventDispatched, Stores } from '@valenced/discord/flux'
import { debounce } from '@valenced/utils/callback'
import { create } from 'zustand'
import {
	deleteDecoration,
	getUserDecoration,
	getUserDecorations,
	setUserDecoration,
} from '../api'
import decorationToString from '../utils/decorationToString'
import discordifyDecoration from '../utils/discordifyDecoration'
import { useUsersDecorationsStore } from './UsersDecorationsStore'
import type { DiscordModules } from '@valenced/discord/types'
import type { Decoration, NewDecoration } from '../api'

interface CurrentUserDecorationsState {
	decorations: Decoration[]
	selectedDecoration: Decoration | null
	fetched: boolean
	fetch: () => Promise<void>
	delete: (decoration: Decoration | string) => Promise<void>
	create: (decoration: NewDecoration) => Promise<void>
	select: (decoration: Decoration | null) => Promise<void>
	clear: () => void
}

const getCurrentUser = () =>
	(
		Stores.UserStore as DiscordModules.Flux.Store<{
			getCurrentUser():
				| {
						id: string
						avatarDecoration?: { asset: string; skuId: string } | null
						avatarDecorationData?: { asset: string; skuId: string } | null
				  }
				| undefined
		}>
	).getCurrentUser()

function updateCurrentUserAvatarDecoration(decoration: Decoration | null) {
	const user = getCurrentUser()
	if (!user) return

	if (decoration) {
		user.avatarDecoration = discordifyDecoration(decoration)
		user.avatarDecorationData = user.avatarDecoration
	}

	useUsersDecorationsStore
		.getState()
		.set(user.id, decoration ? decorationToString(decoration) : null)
	void Dispatcher.dispatch({ type: 'CURRENT_USER_UPDATE', user })
	void Dispatcher.dispatch({ type: 'USER_SETTINGS_ACCOUNT_SUBMIT_SUCCESS' })
}

export const useCurrentUserDecorationsStore =
	create<CurrentUserDecorationsState>()((set, get) => ({
		decorations: [],
		selectedDecoration: null,
		fetched: false,
		fetch: async () => {
			const decorations = await getUserDecorations()
			const selected = await getUserDecoration()
			set({ decorations, selectedDecoration: selected, fetched: true })
		},
		create: async (newDecoration: NewDecoration) => {
			const decoration = (await setUserDecoration(newDecoration)) as Decoration
			set({ decorations: [...get().decorations, decoration] })
		},
		delete: async (decoration: Decoration | string) => {
			const hash = typeof decoration === 'object' ? decoration.hash : decoration
			await deleteDecoration(hash)

			const { selectedDecoration, decorations } = get()
			const newState: Partial<CurrentUserDecorationsState> = {
				decorations: decorations.filter(d => d.hash !== hash),
			}
			if (selectedDecoration?.hash === hash) newState.selectedDecoration = null

			set(newState)
		},
		select: async (decoration: Decoration | null) => {
			set({ selectedDecoration: decoration })
		},
		clear: () =>
			set({ decorations: [], selectedDecoration: null, fetched: false }),
	}))

const debouncedUpdate = debounce(
	(
		state: CurrentUserDecorationsState,
		prevState: CurrentUserDecorationsState,
	) => {
		const decoration = state.selectedDecoration
		const prevDecoration = prevState.selectedDecoration
		if (
			state.fetched !== prevState.fetched ||
			decoration?.hash === prevDecoration?.hash
		)
			return

		void setUserDecoration(decoration)
		updateCurrentUserAvatarDecoration(decoration)
	},
	1000,
)

export const subscriptions = [
	useCurrentUserDecorationsStore.subscribe((state, prevState) => {
		void debouncedUpdate(state, prevState)
	}),
	onFluxEventDispatched('CONNECTION_OPEN', payload => {
		useCurrentUserDecorationsStore.getState().clear()
		return payload
	}),
]
