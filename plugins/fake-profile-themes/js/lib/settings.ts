export interface Settings {
	/** Keep real Nitro theme colours when a profile has them. */
	nitroFirst: boolean
	/** Last colours used by the code generator. */
	primaryColor: string
	accentColor: string
}

export const DefaultSettings: Settings = {
	nitroFirst: true,
	primaryColor: '#5865f2',
	accentColor: '#eb459e',
}
