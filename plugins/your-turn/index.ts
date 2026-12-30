// Imports
import { ToastActionCreators } from '@valenced/discord/actions'
import { onFluxEventDispatched, Stores } from '@valenced/discord/flux'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import SettingsComponent from './settings'
import { DefaultSettings } from './shared'
import type { Settings } from './shared'

// Types
interface SlowmodeStore {
	getSlowmodeCooldownGuess(channelId: string, type: number): number
}

interface ChannelStore {
	getChannel(
		channelId: string,
	): { name?: string; rateLimitPerUser?: number } | undefined
}

interface UserStore {
	getCurrentUser(): { id: string } | undefined
}

interface Payload {
	channelId?: string
	message?: { channel_id: string; author?: { id: string } }
}

// Variables
const SEND = 0
const SETTLE = 500
const TICK = 1000
const EVENTS = [
	'MESSAGE_CREATE',
	'SLOWMODE_RESET_COOLDOWN',
	'SLOWMODE_SET_COOLDOWN',
] as const

// Functions
const store = <T>(name: string) =>
	(Stores as unknown as Record<string, T | undefined>)[name]

const remaining = (channelId: string) =>
	store<SlowmodeStore>('SlowmodeStore')?.getSlowmodeCooldownGuess(
		channelId,
		SEND,
	) ?? 0

const channelOf = (channelId: string) =>
	store<ChannelStore>('ChannelStore')?.getChannel(channelId)

// Plugin
export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: { load: true, default: DefaultSettings },
	start({ cleanup, jsonStorage, plugin }) {
		const timers = new Map<string, ReturnType<typeof setTimeout>>()
		let active = true

		const wait = (channelId: string, ms: number) =>
			timers.set(
				channelId,
				setTimeout(() => done(channelId), Math.min(ms, TICK) + SETTLE),
			)

		const done = (channelId: string) => {
			timers.delete(channelId)
			if (!active) return
			const ms = remaining(channelId)
			if (ms > 0) wait(channelId, ms)
			else
				ToastActionCreators.open(`your-turn-${channelId}`, {
					text: `Your turn in #${channelOf(channelId)?.name ?? 'channel'}`,
					icon: lookupGeneratedIconComponent('ClockIcon'),
				})
		}

		const check = (channelId: string) => {
			try {
				if (!active || timers.has(channelId)) return
				const slowmode = channelOf(channelId)?.rateLimitPerUser ?? 0
				const { minimum } = { ...DefaultSettings, ...jsonStorage.cache }
				if (!slowmode || slowmode < Number(minimum)) return
				const ms = remaining(channelId)
				if (ms > 0) wait(channelId, ms)
			} catch (e) {
				plugin.reportError(e)
			}
		}

		cleanup(
			...EVENTS.map(type =>
				onFluxEventDispatched(type as never, (payload: Payload) => {
					const me = store<UserStore>('UserStore')?.getCurrentUser()?.id
					if (type === 'MESSAGE_CREATE' && payload.message?.author?.id !== me)
						return payload as never
					const channelId = payload.channelId ?? payload.message?.channel_id
					if (channelId) setTimeout(() => check(channelId), SETTLE)
					return payload as never
				}),
			),
			() => {
				active = false
				timers.forEach(clearTimeout)
				timers.clear()
			},
		)
	},
	SettingsComponent,
})
