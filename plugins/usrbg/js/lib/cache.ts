import { NetInfo } from '@valenced/externals/react-native-community'
import { getJsonStorage } from '@valenced/json-storage'
import { pluginStorageDirFor } from '@valenced/plugins/constants'
import { DefaultSettings } from './settings'
import { isUsrbgData, usrbgBanner } from './usrbg'
import type { Settings } from './settings'
import type { UsrbgCache, UsrbgData } from './usrbg'

/**
 * Discord-Custom-Covers/usrbg moved its database to is-hardly.online. This is
 * the public read endpoint used by the current mobile USRBG ports; it returns
 * `{ endpoint, bucket, prefix, users: { id: etag } }`, which is the database
 * plus everything needed to turn an etag into a banner URL.
 */
export const USRBG_LIST_URL = 'https://usrbg.is-hardly.online/users'

const REFRESH_INTERVAL = 24 * 60 * 60 * 1000
const FETCH_TIMEOUT = 30_000
const PLUGIN_ID = 'fyrek1d.usrbg'

const cacheStorage = getJsonStorage<UsrbgCache>(
	`${pluginStorageDirFor(PLUGIN_ID)}/usrbg-cache.json`,
	{
		default: {
			endpoint: '',
			bucket: '',
			prefix: '',
			users: {},
			fetchedAt: 0,
		},
	},
)

export interface UsrbgStatus {
	loaded: boolean
	fetching: boolean
	count: number
	updatedAt: number
	error?: string
}

let data: UsrbgData | undefined
let controller: AbortController | undefined
let timeout: ReturnType<typeof setTimeout> | undefined
let refreshing = false
let loggedIn = false
let status: UsrbgStatus = {
	loaded: false,
	fetching: false,
	count: 0,
	updatedAt: 0,
}

const listeners = new Set<() => void>()

function publish(patch: Partial<UsrbgStatus>) {
	status = { ...status, ...patch }
	for (const listener of listeners) listener()
}

export function subscribeStatus(listener: () => void) {
	listeners.add(listener)
	return () => listeners.delete(listener)
}

export function getStatus(): UsrbgStatus {
	return status
}

/** Looks up a user's banner in the currently loaded database. */
export function bannerFor(userId: string | undefined): string | undefined {
	return usrbgBanner(data, userId)
}

async function readCache(): Promise<UsrbgData | undefined> {
	try {
		const stored = (await cacheStorage.get()) as Partial<UsrbgCache> | null
		const fetchedAt = stored?.fetchedAt
		if (isUsrbgData(stored) && typeof fetchedAt === 'number' && fetchedAt > 0) {
			data = stored
			publish({
				loaded: true,
				count: Object.keys(stored.users).length,
				updatedAt: fetchedAt,
				error: undefined,
			})
			return stored
		}
	} catch (cause) {
		publish({
			error: cause instanceof Error ? cause.message : String(cause),
		})
	}

	return
}

async function refresh(
	settings: Settings,
	force: boolean,
	log: (message: string, error?: unknown) => void,
): Promise<void> {
	if (refreshing) return

	if (
		!force &&
		status.updatedAt > 0 &&
		Date.now() - status.updatedAt < REFRESH_INTERVAL
	)
		return

	refreshing = true
	publish({ fetching: true })

	try {
		const netInfo = await NetInfo.fetch()
		if (netInfo.details?.isConnectionExpensive && !settings.updateOnMetered) {
			log('Skipping USRBG refresh on a metered connection.')
			return
		}

		controller = new AbortController()
		timeout = setTimeout(() => controller?.abort(), FETCH_TIMEOUT)

		const response = await fetch(USRBG_LIST_URL, {
			signal: controller.signal,
			cache: 'no-cache',
		})

		if (!response.ok)
			throw new Error(`USRBG endpoint returned ${response.status}`)

		const body: unknown = await response.json()
		if (!isUsrbgData(body)) throw new Error('USRBG endpoint changed shape')

		data = body
		const fetchedAt = Date.now()
		publish({
			loaded: true,
			count: Object.keys(body.users).length,
			updatedAt: fetchedAt,
			error: undefined,
		})

		await cacheStorage.set({ ...body, fetchedAt }, true)
		if (!loggedIn) {
			loggedIn = true
			log(`Loaded ${Object.keys(body.users).length} USRBG banners.`)
		}
	} catch (cause) {
		if (cause instanceof Error && cause.name === 'AbortError')
			publish({ error: 'Timed out while fetching the USRBG database.' })
		else
			publish({
				error: cause instanceof Error ? cause.message : String(cause),
			})
		log('Failed to refresh the USRBG database.', cause)
	} finally {
		if (timeout) clearTimeout(timeout)
		timeout = undefined
		controller = undefined
		refreshing = false
		publish({ fetching: false })
	}
}

/** Loads the cached database, then refreshes it when it is stale. */
export async function loadUsrbg(
	settings: Settings,
	log: (message: string, error?: unknown) => void,
): Promise<void> {
	if (!data) await readCache()
	await refresh(settings, false, log)
}

/** Forces a refresh, used by the settings row. */
export function refreshUsrbg(
	settings: Settings = DefaultSettings,
	log: (message: string, error?: unknown) => void = (message, error) =>
		console.warn(`[usrbg] ${message}`, error ?? ''),
): void {
	void refresh(settings, true, log)
}

/** Aborts an in-flight request when the plugin stops. */
export function stopUsrbg(): void {
	controller?.abort()
	if (timeout) clearTimeout(timeout)
	timeout = undefined
	controller = undefined
}
