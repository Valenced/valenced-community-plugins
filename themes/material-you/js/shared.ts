import type { Style } from './seed'

export interface Settings {
	/** Chroma multiplier for Discord's grays */
	saturation: number
	source: 'system' | 'custom'
	/** `#rrggbb` used by the custom source */
	seed: string
	/** `system` keeps the system palette as is */
	style: Style | 'system'
}

export const DefaultSettings: Settings = {
	saturation: 1,
	source: 'system',
	seed: '#5865f2',
	style: 'system',
}
