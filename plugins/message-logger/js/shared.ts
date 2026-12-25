export interface Settings {
	logDeletes: boolean
	logEdits: boolean
	ignoreSelf: boolean
	ignoreBots: boolean
	/** User IDs, separated by anything that isn't a digit */
	ignoredUsers: string
}

export const DefaultSettings: Settings = {
	logDeletes: true,
	logEdits: true,
	ignoreSelf: false,
	ignoreBots: false,
	ignoredUsers: '',
}
