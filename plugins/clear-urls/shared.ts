export interface Settings {
	enabled: boolean
	cleanOnCopy: boolean
	cleanIncoming: boolean
}

export const DefaultSettings: Settings = {
	enabled: true,
	cleanOnCopy: true,
	cleanIncoming: true,
}
