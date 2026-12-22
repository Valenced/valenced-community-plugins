export interface Settings {
	profiles: boolean
	members: boolean
	dms: boolean
}

export const DefaultSettings: Settings = {
	profiles: true,
	members: true,
	dms: true,
}
