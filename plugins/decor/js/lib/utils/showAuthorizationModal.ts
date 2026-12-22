import { lookupModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { lookupModule } from '@valenced/modules/finders'
import {
	createFilterGenerator,
	FilterScopes,
} from '@valenced/modules/finders/filters'
import { createElement } from 'react'
import { AUTHORIZE_URL, CLIENT_ID } from '../constants'
import { useAuthorizationStore } from '../stores/AuthorizationStore'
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
		([pending]) => `decor.ensureImportedPaths(${pending.size})`,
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
			redirectUri: AUTHORIZE_URL,
			scopes: ['identify'],
			responseType: 'code',
			permissions: 0n,
			cancelCompletesFlow: false,
			callback: async ({ location }: { location: string }) => {
				const url = new URL(location)
				url.searchParams.append('client', 'Valenced')

				const req = await fetch(url)

				if (req?.ok) {
					const responseText = await req.text()
					useAuthorizationStore.getState().setToken(responseText)
				} else {
					modalActions.pop()
				}
			},
			dismissOAuthModal: () => modalActions.pop(),
		}),
	)
}
