import { ToastActionCreators } from '@valenced/discord/actions'
import {
	authModal,
	checkAuthentication,
	fetchWithTimeout,
	getDomain,
	getStorage,
} from './auth'

export let databaseTimezones = {}

async function fetchTimezone(url: string, options: RequestInit = {}) {
	try {
		const response = await fetchWithTimeout(
			url,
			{ headers: { Accept: 'application/json' }, ...options },
			5000,
		)

		if (!response.ok) return null

		const data = await response.json()
		return typeof data?.timezone === 'string' ? data.timezone : null
	} catch {
		return null
	}
}

export const getTimezone = (userId: string) =>
	fetchTimezone(`${getDomain()}/v1/get?id=${encodeURIComponent(userId)}`)

export const getOwnTimezone = () =>
	fetchTimezone(`${getDomain()}/v1/me`, { credentials: 'include' })

async function withAuth<T>(afterAuth: () => Promise<T>) {
	if (await checkAuthentication()) return afterAuth()

	return new Promise<T>(resolve => {
		authModal(() => afterAuth().then(resolve))
	})
}

async function setTimezoneInternal(timezone: string) {
	try {
		const response = await fetchWithTimeout(
			`${getDomain()}/v1/set`,
			{
				method: 'POST',
				headers: {
					'Content-Type': 'application/x-www-form-urlencoded',
					Accept: 'application/json',
				},
				credentials: 'include',
				body: `timezone=${encodeURIComponent(timezone)}`,
			},
			10_000,
		)

		if (!response.ok) {
			return false
		}

		ToastActionCreators.open('TIMEZONE_SET_SUCCESS', {
			text: 'Timezone updated successfully!',
			variant: 'success',
		})
		return true
	} catch {
		return false
	}
}

export const setTimezone = (timezone: string) =>
	withAuth(() => setTimezoneInternal(timezone))

async function deleteTimezoneInternal() {
	try {
		const response = await fetchWithTimeout(
			`${getDomain()}/v1/delete`,
			{
				method: 'DELETE',
				headers: { Accept: 'application/json' },
				credentials: 'include',
			},
			10_000,
		)

		if (!response.ok) {
			return false
		}

		ToastActionCreators.open('TIMEZONE_DELETE_SUCCESS', {
			text: 'Timezone deleted successfully!',
			variant: 'success',
		})
		return true
	} catch {
		return false
	}
}

export const deleteTimezone = () => withAuth(() => deleteTimezoneInternal())

export const syncTimezone = () =>
	withAuth(async () => {
		const savedTimezone = await getOwnTimezone()
		if (savedTimezone) await getStorage()?.set({ timezone: savedTimezone })
	})

export const resetTimezone = async () => {
	try {
		await getStorage()?.set({ timezone: null })
		await deleteTimezone()
	} catch (error) {
		console.error('Error resetting timezone:', error)

		ToastActionCreators.open('TIMEZONE_RESET_FAILED', {
			text: 'Failed to reset database timezone',
			variant: 'critical',
		})
	}
}

export async function loadDatabaseTimezones() {
	try {
		const response = await fetchWithTimeout(
			`${getDomain()}/v1/timezones`,
			{ headers: { Accept: 'application/json' } },
			10_000,
		)

		if (!response.ok) return []

		const names: string[] = await response.json()

		databaseTimezones = Object.fromEntries(names.map(name => [name, name]))

		return names.sort()
	} catch {
		return []
	}
}

export function formatTimeZone(
	timezone: string,
	timestamp: string | number | Date,
	twentyFourHourFormat: boolean,
) {
	const date = timestamp instanceof Date ? timestamp : new Date(timestamp)

	try {
		return new Intl.DateTimeFormat(undefined, {
			hour: twentyFourHourFormat ? '2-digit' : 'numeric',
			minute: '2-digit',
			hour12: !twentyFourHourFormat,
			timeZone: timezone,
			timeZoneName: 'short',
		}).format(date)
	} catch {
		return timezone
	}
}

export function formatTimeZoneFull(
	timezone: string,
	timestamp: string | number | Date,
	twentyFourHourFormat: boolean,
) {
	const date = timestamp instanceof Date ? timestamp : new Date(timestamp)

	try {
		return new Intl.DateTimeFormat(undefined, {
			weekday: 'long',
			year: 'numeric',
			month: 'long',
			day: 'numeric',
			hour: 'numeric',
			minute: 'numeric',
			hour12: !twentyFourHourFormat,
			timeZone: timezone,
		}).format(date)
	} catch {
		return timezone
	}
}
