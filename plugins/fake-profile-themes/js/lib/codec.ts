/**
 * 3y3 ("eyes") profile-code codec.
 *
 * A visible bio stays untouched. The colours are appended as invisible
 * characters from the Unicode Tags block, where every tag character is the
 * original ASCII character shifted by U+E0000.
 *
 * The wire format is the one Vencord's FakeProfileThemes and YABDP4Nitro use:
 *
 *     [#rrggbb,#rrggbb]
 *
 * Reading is deliberately more forgiving: a single colour, no brackets, or a
 * comma-separated pair are all accepted, as long as every colour is exactly
 * `#rrggbb` after decoding.
 */

export const TAG_OFFSET = 0xe0000
export const TAG_LAST = 0xe007f
const MAX_TAG_BLOCK = 0xe0fff
const HEX_COLOUR = /^#[0-9a-f]{6}$/i

export type ThemeColors = [primary: number, accent: number]

/** Formats a number as `#rrggbb`. */
export function toHex(colour: number): string {
	const value = Math.max(0, Math.min(0xffffff, Math.trunc(colour)))
	return `#${value.toString(16).padStart(6, '0')}`
}

/** Normalises `#RGB`, `#RRGGBB`, `RRGGBB` or a number to `#rrggbb`. */
export function normaliseHex(input: string | number): string | null {
	if (typeof input === 'number')
		return Number.isFinite(input) ? toHex(input) : null

	let value = input.trim()
	if (!value.startsWith('#')) value = `#${value}`

	if (/^#[0-9a-f]{3}$/i.test(value)) {
		const [, r, g, b] = value
		value = `#${r}${r}${g}${g}${b}${b}`
	}

	return HEX_COLOUR.test(value) ? value.toLowerCase() : null
}

/** Converts visible ASCII to invisible Unicode Tags. */
function hide(text: string): string {
	return Array.from(text, character => {
		const point = character.codePointAt(0)!
		if (point < 0x20 || point > 0x7f)
			throw new Error('3y3 codes can only hide printable ASCII')
		return String.fromCodePoint(point + TAG_OFFSET)
	}).join('')
}

/**
 * Builds the invisible string to paste at the end of a bio.
 *
 * The leading space keeps the invisible block visually separated from the
 * visible bio. Vencord and YABDP4Nitro both emit this shape, so a code made
 * here is readable by those clients (and vice versa).
 */
export function encode3y3(
	primary: string | number,
	accent?: string | number,
): string {
	const first = normaliseHex(primary)
	const second = accent === undefined ? first : normaliseHex(accent)

	if (!first || !second)
		throw new Error('Colours must be #rrggbb (or #rgb) hex values')

	return ` ${hide(`[${first},${second}]`)}`
}

/** Collects the ASCII characters hidden in a bio. */
export function decodeTags(bio: string | null | undefined): string {
	if (!bio) return ''

	let ascii = ''
	for (const character of bio) {
		const point = character.codePointAt(0)!
		if (point >= TAG_OFFSET && point <= MAX_TAG_BLOCK)
			ascii += String.fromCodePoint(point - TAG_OFFSET)
	}

	return ascii
}

/**
 * Decodes the first two valid `#rrggbb` colours from a bio.
 *
 * Only characters from the tag block are considered, so ordinary visible text
 * can never be mistaken for a theme. When only one colour is present it is
 * used for both stops.
 */
export function decode3y3(bio: string | null | undefined): ThemeColors | null {
	const ascii = decodeTags(bio)
	if (!ascii) return null

	const colours: number[] = []
	for (const match of ascii.matchAll(/#[0-9a-f]{6}(?![0-9a-f])/gi)) {
		const token = match[0]
		if (!HEX_COLOUR.test(token)) continue
		colours.push(Number.parseInt(token.slice(1), 16))
		if (colours.length === 2) break
	}

	if (!colours.length) return null
	return [colours[0]!, colours[1] ?? colours[0]!]
}

/** Removes the invisible code (and the space before it) from a displayed bio. */
export function strip3y3(bio: string): string {
	return bio.replace(/\s?[\u200b\u{e0000}-\u{e0fff}]+/gu, '')
}

/** Strips the code from a string or Discord's `{ value }` bio preview object. */
export function stripPreviewBio<T>(value: T): T {
	if (typeof value === 'string') return strip3y3(value) as T
	if (
		value &&
		typeof value === 'object' &&
		typeof (value as { value?: unknown }).value === 'string'
	)
		return {
			...(value as object),
			value: strip3y3((value as unknown as { value: string }).value),
		} as unknown as T
	return value
}
