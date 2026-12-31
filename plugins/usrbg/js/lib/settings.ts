export interface Settings {
	/** Keep a real Nitro banner when the profile has one. */
	nitroFirst: boolean
	/** Allow the database refresh on a metered connection. */
	updateOnMetered: boolean
}

export const DefaultSettings: Settings = {
	nitroFirst: true,
	updateOnMetered: false,
}
