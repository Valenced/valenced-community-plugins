import { ToastActionCreators } from '@valenced/discord/actions'
import { lookupModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { lookupModule } from '@valenced/modules/finders'
import {
	createFilterGenerator,
	FilterScopes,
} from '@valenced/modules/finders/filters'
import { createElement } from 'react'
import { storage } from '../storage'
import { API_URL, CLIENT_ID } from './constants'
import { jsonFetch } from './utils'
import type { ComponentType } from 'react'

const ModalActionCreatorsPath = 'actions/ModalActionCreators.tsx'
const OAuth2AuthorizeModalPath =
	'modules/oauth2/native/OAuth2AuthorizeModal.tsx'

/** Force-initializes modules until their imported paths are available, like rain's finders. */
function ensureImportedPaths(paths: string[]) {
	const remaining = new Set(
		paths.filter(path => lookupModuleWithImportedPath(path)[1] === undefined),
	)
	if (!remaining.size) return

	const filter = createFilterGenerator<[Set<string>]>(
		([pending], _, __, initialized) => {
			if (!initialized) return true

			for (const path of pending) {
				if (lookupModuleWithImportedPath(path)[1] !== undefined)
					pending.delete(path)
			}
			return pending.size === 0
		},
		([pending]) => `reviewdb.ensureImportedPaths(${pending.size})`,
		FilterScopes.Uninitialized | FilterScopes.Initialized,
	)

	lookupModule(filter(remaining))
}

export default () => {
	ensureImportedPaths([ModalActionCreatorsPath, OAuth2AuthorizeModalPath])

	const [modalModule] = lookupModuleWithImportedPath<any>(
		ModalActionCreatorsPath,
	)
	const modalActions = modalModule?.default ?? modalModule
	if (typeof modalActions?.push !== 'function') return

	const [oauthModule] = lookupModuleWithImportedPath<any>(
		OAuth2AuthorizeModalPath,
	)
	const OAuth2AuthorizeModal: ComponentType<any> | undefined =
		oauthModule?.default ?? oauthModule
	if (!OAuth2AuthorizeModal) return

	modalActions.push(() =>
		createElement(OAuth2AuthorizeModal, {
			clientId: CLIENT_ID,
			redirectUri: `${API_URL}/auth`,
			scopes: ['identify'],
			responseType: 'code',
			permissions: 0n,
			cancelCompletesFlow: false,
			callback: async ({ location }: { location: string }) => {
				try {
					const url = new URL(location)
					url.searchParams.append('returnType', 'json')
					url.searchParams.append('clientMod', 'vendetta')

					const { token, success, message } = await jsonFetch<{
						token: string
						success: boolean
						message: string
					}>(url, { headers: { accept: 'application/json' } })

					if (success) {
						await storage.set({ authToken: token })
					} else {
						modalActions.pop()
						throw new Error(message)
					}
				} catch (e) {
					modalActions.pop()
					ToastActionCreators.open('ReviewDB_AUTH_FAILED', {
						text: 'Authorization failed! Try again later.',
						variant: 'critical',
					})
					console.error('ReviewDB authorization failed', e)
				}
			},
			dismissOAuthModal: () => modalActions.pop(),
		}),
	)
}
