import {
	argbFromHex,
	Hct,
	hexFromArgb,
	QuantizerCelebi,
	SchemeContent,
	SchemeExpressive,
	SchemeFruitSalad,
	SchemeMonochrome,
	SchemeNeutral,
	SchemeRainbow,
	SchemeTonalSpot,
	SchemeVibrant,
	Score,
} from '@material/material-color-utilities'
import type { TonalPalette } from '@material/material-color-utilities'
import type { Palette } from './native'

export const Styles = {
	tonalSpot: SchemeTonalSpot,
	neutral: SchemeNeutral,
	vibrant: SchemeVibrant,
	expressive: SchemeExpressive,
	rainbow: SchemeRainbow,
	fruitSalad: SchemeFruitSalad,
	content: SchemeContent,
	monochrome: SchemeMonochrome,
}

export type Style = keyof typeof Styles

// Android's shades 0 to 1000
const Tones = [100, 99, 95, 90, 80, 70, 60, 50, 40, 30, 20, 10, 0]

const shadesOf = (palette: TonalPalette) =>
	Tones.map(tone => hexFromArgb(palette.tone(tone)))

/** The palette Android 13+ generates for a wallpaper with this color */
export function paletteOf(seed: string, style: Style): Palette {
	const scheme = new Styles[style](Hct.fromInt(argbFromHex(seed)), false, 0)
	return {
		accent1: shadesOf(scheme.primaryPalette),
		accent2: shadesOf(scheme.secondaryPalette),
		accent3: shadesOf(scheme.tertiaryPalette),
		neutral1: shadesOf(scheme.neutralPalette),
		neutral2: shadesOf(scheme.neutralVariantPalette),
	}
}

/** Up to 4 colors, best first, picked like the system's wallpaper colors */
export const seedsOf = (pixels: number[]) =>
	Score.score(QuantizerCelebi.quantize(pixels, 128)).map(hexFromArgb)
