import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'

// Discord 358.15 native message IDs. Keep the English label if a key moves.
const keys = {
	Servers: 'JN9c36',
	'Direct Messages': 'YUU0RF',
	All: 'iWyjNt',
	Unreads: 'sRUdB8',
	'Search servers': 'vf3ZTa',
	'Search direct messages': 'pw+r5b',
	'No matches found': '6HXiuE',
	"You're all caught up": 'DonStq',
	'No servers to show': '52UOf9',
	'No direct messages to show': '2bfiLk',
	'Server folder': 'xV9hVh',
	Folder: 'ebAnWE',
	'Folder name': 'tGRbjA',
	'View all servers': '32u1Dx',
	'Create a server': 'B44MTm',
	'Start a direct message': 'jD1qzM',
	'List view': '4HXEZG',
	'Grid view': '3jrUBj',
	Collapse: 'iTcuma',
	Expand: 'pU5Dut',
	Appearance: 'iHH+ky',
	Gestures: '4NDJgM',
	unread: 'x5zAGZ',
} as const

interface DiscordIntl {
	intl: { string(message: unknown): string }
	t: Record<string, unknown>
	getAvailableLocales(): unknown
}

let messages: DiscordIntl | undefined

export function bindMessages() {
	const unsubscribe = getModules(
		withProps<DiscordIntl>('intl', 't', 'getAvailableLocales'),
		module => {
			messages = module
		},
		{ max: 1 },
	)
	return () => {
		unsubscribe()
		messages = undefined
	}
}

export type DrawerLabel = keyof typeof keys

export function labelFor(label: DrawerLabel, fallback: string = label) {
	if (!messages) return fallback
	const key = keys[label]
	try {
		const entry = messages.t[key]
		if (entry == null) return fallback
		const value = messages.intl.string(entry)
		return value && value !== key ? value : fallback
	} catch {
		return fallback
	}
}
