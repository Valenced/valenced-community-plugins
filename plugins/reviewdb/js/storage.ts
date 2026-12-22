import type { JsonStorage } from '@valenced/json-storage'

export interface Settings {
	authToken: string
	useThemedSend: boolean
	showWarning: boolean
}

export const DefaultSettings: Settings = {
	authToken: '',
	useThemedSend: true,
	showWarning: true,
}

export let storage: JsonStorage<Settings>

export function setStorage(s: JsonStorage<Settings>) {
	storage = s
}

export function getSettings(): Settings {
	return {
		...DefaultSettings,
		...(storage.cache as Partial<Settings> | undefined),
	}
}

export function useReviewDBSettings(): Settings {
	return { ...DefaultSettings, ...storage.use() }
}
