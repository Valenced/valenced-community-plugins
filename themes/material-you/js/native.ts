import {
	callNativeMethod,
	callNativeMethodSync,
} from '@valenced/modules/native'

export const PaletteNames = [
	'accent1',
	'accent2',
	'accent3',
	'neutral1',
	'neutral2',
] as const

export type PaletteName = (typeof PaletteNames)[number]

/** Shades 0 to 1000 as `#rrggbb`, lightest first */
export type Palette = Record<PaletteName, string[]> & {
	/** Android 14+ */
	surface?: string[]
	/** The wallpaper's primary color, only on system palettes */
	seed?: string
}

/** `null` without system colors (before Android 12, iOS) */
export function readPalette(): Palette | null {
	try {
		const json = callNativeMethodSync('palmdevs.material-you.palette', [])
		return json && JSON.parse(json)
	} catch {
		return null
	}
}

/** Opaque ARGB pixels of a downscaled image */
export async function readPixels(uri: string): Promise<number[]> {
	return JSON.parse(
		await callNativeMethod('palmdevs.material-you.pixels', [uri]),
	)
}

declare module '@valenced/modules/native' {
	interface NativeMethods {
		'palmdevs.material-you.palette': [[], string | null]
		'palmdevs.material-you.pixels': [[uri: string], string]
	}
}
