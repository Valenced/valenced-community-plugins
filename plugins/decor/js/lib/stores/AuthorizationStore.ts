import { onFluxEventDispatched, Stores } from '@valenced/discord/flux'
import { create } from 'zustand'
import type { DiscordModules } from '@valenced/discord/types'
import type { JsonStorage } from '@valenced/json-storage'

export interface AuthorizationStorage {
	tokens: Record<string, string | null>
}

interface AuthorizationState {
	token: string | null
	tokens: Record<string, string | null>
	init: () => void
	setToken: (token: string | null) => void
	isAuthorized: () => boolean
}

const getCurrentUser = () =>
	(
		Stores.UserStore as DiscordModules.Flux.Store<{
			getCurrentUser(): { id: string } | undefined
		}>
	).getCurrentUser()

let authStorage: JsonStorage<AuthorizationStorage> | undefined

export const useAuthorizationStore = create<AuthorizationState>()(
	(set, get) => ({
		token: null,
		tokens: {},

		init: () => {
			const user = getCurrentUser()
			if (!user?.id) return

			const { tokens } = get()
			set({ token: tokens[user.id] ?? null })
		},

		setToken: token => {
			const user = getCurrentUser()
			if (!user?.id) return

			const tokens = { ...get().tokens, [user.id]: token }
			set({ token, tokens })
			void authStorage?.set({ tokens }).catch(() => {})
		},

		isAuthorized: () => !!get().token,
	}),
)

export async function hydrateAuthorizationStore(
	jsonStorage: JsonStorage<AuthorizationStorage>,
) {
	authStorage = jsonStorage
	try {
		await jsonStorage.get()
	} catch {}

	const current = useAuthorizationStore.getState()
	useAuthorizationStore.setState({
		tokens: { ...(jsonStorage.cache?.tokens ?? {}), ...current.tokens },
	})
	current.init()
}

export const unsubscribe = onFluxEventDispatched('CONNECTION_OPEN', payload => {
	useAuthorizationStore.getState().init()
	return payload
})
