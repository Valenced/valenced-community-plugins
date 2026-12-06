export type ShapePreset = 'circle' | 'square'

export interface Settings {
	preset: ShapePreset
}

export const DefaultSettings: Settings = {
	preset: 'circle',
}
