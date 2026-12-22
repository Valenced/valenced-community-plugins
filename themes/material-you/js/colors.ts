import { hexToLab, labToHex } from './lab'
import { PaletteNames } from './native'
import type { ThemeBase, ThemeColors } from '@valenced/themes-api/types'
import type { Lab } from './lab'
import type { Palette, PaletteName } from './native'

export type SemanticDefinitions = Record<
	string,
	Record<ThemeBase, { raw: string; opacity: number }>
>

type Source = PaletteName | 'surface'

const RawPalettes: [RegExp, Source][] = [
	[/^(NEUTRAL|PRIMARY|PLUM)_\d+$/, 'surface'],
	// Gray overlays, like Material's surface tint
	[/^OPACITY_\d+$/, 'accent1'],
	[/^(BLURPLE|BRAND|OPACITY_BLURPLE)_\d+$/, 'accent1'],
]

const Gray = /^(NEUTRAL|PRIMARY|PLUM|OPACITY)_\d+$/

const rawPaletteOf = (name: string) =>
	RawPalettes.find(([pattern]) => pattern.test(name))?.[1]

function semanticPaletteOf(name: string, ref: string): Source | undefined {
	// Outlines stay neutral
	if (name.includes('BORDER') && /^OPACITY_\d+$/.test(ref)) return 'neutral2'
	if (name === 'TEXT_LINK' || name === 'BORDER_FOCUS') return 'accent1'
	return rawPaletteOf(ref)
}

const Bases: ThemeBase[] = ['dark', 'darker', 'light', 'midnight']
const Hex = /^#[\da-f]{6}([\da-f]{2})?$/i

/** Recolors `#rrggbb[aa]` with the palette's hue and chroma at the same lightness */
function retinterOf(shades: string[]) {
	// Black has no hue, so darker colors keep the darkest shade's
	const tones = shades
		.map(hexToLab)
		.filter(([tone]) => tone >= 1)
		.sort((x, y) => x[0] - y[0])

	return (hex: string, saturation: number) => {
		const [l] = hexToLab(hex)
		if (l < 1) return hex

		// Interpolated so close background layers stay apart
		const i = tones.findIndex(([tone]) => tone >= l)
		const hi = tones[i === -1 ? tones.length - 1 : i]!
		const lo = i === -1 ? hi : tones[Math.max(0, i - 1)]!
		const t = hi[0] === lo[0] ? 0 : (l - lo[0]) / (hi[0] - lo[0])
		const lab: Lab = [
			l,
			(lo[1] + (hi[1] - lo[1]) * t) * saturation,
			(lo[2] + (hi[2] - lo[2]) * t) * saturation,
		]

		return labToHex(lab) + hex.slice(7)
	}
}

export function materialColorsOf(
	palette: Palette,
	raw: Record<string, string>,
	semantic: SemanticDefinitions,
	saturation: number,
): ThemeColors {
	const retint = {} as Record<Source, ReturnType<typeof retinterOf>>
	for (const name of PaletteNames) retint[name] = retinterOf(palette[name])
	// Can differ from neutral1 in some schemes
	retint.surface = retinterOf(palette.surface ?? palette.neutral1)

	const saturationOf = (ref: string) => (Gray.test(ref) ? saturation : 1)

	const rawOut: Record<string, string> = {}
	for (const [name, value] of Object.entries(raw)) {
		const target = rawPaletteOf(name)
		if (target && Hex.test(value))
			rawOut[name] = retint[target](value, saturationOf(name))
	}

	// Native views read some colors from per-theme resources instead of raw ones
	const semanticOut = {} as Record<ThemeBase, Record<string, string>>
	for (const base of Bases) {
		const colors: Record<string, string> = (semanticOut[base] = {})

		for (const [name, definition] of Object.entries(semantic)) {
			const { raw: ref, opacity } = definition[base]
			const target = semanticPaletteOf(name, ref)
			const original = raw[ref]
			if (!target || !original || !Hex.test(original)) continue

			let value = retint[target](original, saturationOf(ref))

			// Discord appends the opacity to colors without alpha
			if (value.length === 7 && opacity < 1)
				value += Math.round(opacity * 255)
					.toString(16)
					.padStart(2, '0')

			colors[name] = value
		}
	}

	return { semantic: semanticOut, raw: rawOut }
}
