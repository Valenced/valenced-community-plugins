import { ToastActionCreators } from '@valenced/discord/actions'
import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { sleep } from '@valenced/utils/promise'
import type { JsonStorage } from '@valenced/json-storage'
import type { Settings } from './index'

export const api = 'https://timezone.creations.works'

const DISCORD_CLIENT_ID = '1377021506810417173'
const OAUTH_UTILS_MODULE_ID = 10743

type AuthCallback = () => void
type OpenOAuth2Modal = (options: OAuthModalOptions) => void

interface OAuthModalOptions {
	clientId: string
	redirectUri: string
	responseType: 'code'
	scopes: string[]
	permissions: bigint
	cancelCompletesFlow: boolean
	callback: (result?: unknown) => void
}

interface ApplicationUtils {
	openOAuth2Modal?: OpenOAuth2Modal
}

interface ApplicationUtilsExport extends ApplicationUtils {
	default?: ApplicationUtils
}

let settingsStorage: JsonStorage<Settings> | null = null

export const initStorage = (storageValue: JsonStorage<Settings>) =>
	(settingsStorage = storageValue)

export const getStorage = () => settingsStorage

export const getDomain = () => settingsStorage?.cache?.databaseUrl ?? api

const getRedirectUri = () => `${getDomain()}/auth/discord/callback`

function getOpenOAuth2Modal(): OpenOAuth2Modal | null {
	const [moduleFromLookup] = lookupModule(
		withProps<ApplicationUtilsExport>('openOAuth2Modal'),
	)

	const metroGlobal = globalThis as typeof globalThis & {
		__r?: (id: number) => unknown
	}

	const moduleFromMetro = metroGlobal.__r?.(OAUTH_UTILS_MODULE_ID) as
		| ApplicationUtilsExport
		| undefined

	const openOAuthModal =
		moduleFromLookup?.openOAuth2Modal ??
		moduleFromLookup?.default?.openOAuth2Modal ??
		moduleFromMetro?.openOAuth2Modal ??
		moduleFromMetro?.default?.openOAuth2Modal

	return typeof openOAuthModal === 'function' ? openOAuthModal : null
}

export async function fetchWithTimeout(
	url: string,
	options: RequestInit = {},
	timeoutMs = 10_000,
): Promise<Response> {
	const controller = new AbortController()
	const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs)

	try {
		return await fetch(url, { ...options, signal: controller.signal })
	} finally {
		clearTimeout(timeoutHandle)
	}
}

function getRedirectUrl(result: unknown, redirectUri: string): string | null {
	const nestedResult = result as { location?: { location?: unknown } } | null

	return (
		(
			[
				result,
				nestedResult?.location,
				nestedResult?.location?.location,
			] as unknown[]
		).find(
			(candidate): candidate is string =>
				typeof candidate === 'string' && candidate.startsWith(redirectUri),
		) ?? null
	)
}

export async function checkAuthentication(): Promise<boolean> {
	try {
		const response = await fetchWithTimeout(
			`${getDomain()}/v1/me`,
			{ credentials: 'include', headers: { Accept: 'application/json' } },
			5000,
		)

		return response.ok
	} catch {
		return false
	}
}

async function waitForAuthentication(
	completeAuth: () => void,
	isFinished: () => boolean,
) {
	for (let attempt = 0; attempt < 60 && !isFinished(); attempt++) {
		if (await checkAuthentication()) return completeAuth()
		await sleep(500)
	}
}

export function authModal(callback?: AuthCallback) {
	const openOAuthModal = getOpenOAuth2Modal()
	if (!openOAuthModal) return

	const redirectUri = getRedirectUri()
	let finished = false

	const completeAuth = () => {
		if (finished) return

		finished = true

		ToastActionCreators.open('TIMEZONE_AUTH_SUCCESS', {
			text: 'Authorization successful!',
			variant: 'success',
		})

		callback?.()
	}

	openOAuthModal({
		clientId: DISCORD_CLIENT_ID,
		redirectUri,
		responseType: 'code',
		scopes: ['identify'],
		permissions: 0n,
		cancelCompletesFlow: false,
		callback: async authResult => {
			const redirectUrl = getRedirectUrl(authResult, redirectUri)
			if (!redirectUrl) return

			try {
				const response = await fetchWithTimeout(
					redirectUrl,
					{
						credentials: 'include',
						headers: { Accept: 'application/json' },
					},
					10_000,
				)

				if (response.ok) completeAuth()
			} catch {
				return
			}
		},
	})

	waitForAuthentication(completeAuth, () => finished)
}
