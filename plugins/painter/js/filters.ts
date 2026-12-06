/**
 * Element and module filters.
 *
 * React prop filters are named `withReact*` to distinguish them from Valence's
 * module `withProps` filter, which matches Metro module exports.
 *
 * @example Find elements that use a color
 * ```ts
 * const unsub = color.finders.findElements(
 *   color.filters.withColor('rgba(38, 39, 50, 0.65)'),
 *   ({ type, props }) => console.log(type, props),
 * )
 * ```
 */
import { Tokens } from '@valenced/discord/common/tokens'
import {
	createFilterGenerator,
	FilterScopes,
} from '@valenced/modules/finders/filters'
import { ReactNative } from '@valenced/react'

// #region Element filters

export interface ElementInfo {
	/** The element type, e.g. `View` or a React component. */
	type: any
	props: Record<string, any>
	key?: any
	/** Which runtime created the element. */
	runtime: 'jsx' | 'createElement'
}

export interface ElementFilter {
	(info: ElementInfo): boolean
	readonly key: string
	and(other: ElementFilter): ElementFilter
	or(other: ElementFilter): ElementFilter
	not(): ElementFilter
}

/**
 * Create a composable filter for rendered elements.
 *
 * @param key Human readable key, used for debugging and composition.
 * @param predicate Whether the element matches.
 */
export function createElementFilter(
	key: string,
	predicate: (info: ElementInfo) => boolean,
): ElementFilter {
	const filter = ((info: ElementInfo) => {
		try {
			return predicate(info)
		} catch {
			return false
		}
	}) as ElementFilter

	Object.defineProperty(filter, 'key', { value: key, enumerable: true })
	Object.defineProperty(filter, 'and', {
		value: (other: ElementFilter) =>
			createElementFilter(
				`(${key} && ${other.key})`,
				info => filter(info) && other(info),
			),
	})
	Object.defineProperty(filter, 'or', {
		value: (other: ElementFilter) =>
			createElementFilter(
				`(${key} || ${other.key})`,
				info => filter(info) || other(info),
			),
	})
	Object.defineProperty(filter, 'not', {
		value: () => createElementFilter(`!(${key})`, info => !filter(info)),
	})

	return filter
}

/** Match elements that have all of the given React props. */
export function withReactProps(...props: string[]): ElementFilter {
	return createElementFilter(`find.reactProps(${props.join(',')})`, element =>
		props.every(prop => prop in element.props),
	)
}

/** Match elements with an exact React prop value. */
export function withReactPropValue(
	prop: string,
	value: unknown,
): ElementFilter {
	return createElementFilter(`find.reactProp(${prop})`, element =>
		Object.is(element.props[prop], value),
	)
}

export type ColorInput = string | Record<PropertyKey, any>

/**
 * Match elements whose props contain a color equal to one of `colors`.
 *
 * Only accepts:
 * - hex colors (`#fff`, `#1e1f22`, `#1e1f22cc`)
 * - raw color names (`BLURPLE_50`)
 * - semantic tokens (`BACKGROUND_SCRIM`, `Tokens.default.colors.BACKGROUND_SCRIM`)
 *
 * Semantic tokens are resolved for every theme, so elements that already
 * resolved the token to a hex string still match. Token objects/names also
 * match directly.
 */
export function withColor(...colors: ColorInput[]): ElementFilter {
	const matches = createColorMatcher(colors)
	return createElementFilter(
		`find.color(${colors
			.map(color =>
				typeof color === 'string' ? color : (semanticName(color) ?? '[object]'),
			)
			.join(',')})`,
		element =>
			scanValue(
				element.props,
				(value, key) => key !== 'children' && matches(value),
			),
	)
}

/** Match elements that do not contain any of the given colors. */
export function withoutColor(...colors: ColorInput[]): ElementFilter {
	return withColor(...colors).not()
}

/**
 * Match elements whose own `style.backgroundColor` is one of `colors`.
 * Unlike {@link withColor}, this ignores unrelated props and does not scan
 * children.
 */
export function withBackgroundColor(...colors: ColorInput[]): ElementFilter {
	const matches = createColorMatcher(colors)
	return createElementFilter(
		`find.backgroundColor(${colors
			.map(color =>
				typeof color === 'string' ? color : (semanticName(color) ?? '[object]'),
			)
			.join(',')})`,
		element =>
			flattenStyles(element.props?.style).some(
				style => 'backgroundColor' in style && matches(style.backgroundColor),
			),
	)
}

/** Match elements whose `style` passes a predicate. Handles style arrays. */
export function withStyle(
	prop: string,
	predicate: (style: Record<string, any>) => boolean,
): ElementFilter {
	return createElementFilter(`find.style(${prop})`, element =>
		flattenStyles(element.props?.[prop]).some(style => predicate(style)),
	)
}

/** Match elements with an arbitrary React prop predicate. */
export function withPropMatching(
	predicate: (props: Record<string, any>, info: ElementInfo) => boolean,
	key = 'find.match',
): ElementFilter {
	return createElementFilter(key, info => predicate(info.props, info))
}

/** True for host components such as `View`/`Pressable`, false for composites. */
export function isHostComponentType(type: any): boolean {
	if (!type) return false
	if (typeof type === 'string') return true

	try {
		const {
			View,
			Pressable,
			TouchableOpacity,
			ScrollView,
			SafeAreaView,
			ImageBackground,
			KeyboardAvoidingView,
		} = ReactNative

		return (
			type === View ||
			type === Pressable ||
			type === TouchableOpacity ||
			type === ScrollView ||
			type === SafeAreaView ||
			type === ImageBackground ||
			type === KeyboardAvoidingView
		)
	} catch {
		return false
	}
}

// #endregion

// #region Color utilities

/**
 * Build a matcher for hex, raw and semantic colors.
 *
 * Semantic colors resolve through Discord's token internals, so overrides
 * applied by `api.themes` are respected.
 */
export function createColorMatcher(
	colors: ColorInput[],
): (value: unknown) => boolean {
	const names = new Set<string>()
	const values = new Set<string>()

	const tokens = (Tokens as any)?.default
	const internal = tokens?.internal
	const rawColors: Record<string, string> = tokens?.unsafe_rawColors ?? {}
	const semanticColors: Record<string, any> = tokens?.colors ?? {}
	const themes: any[] = Object.values(tokens?.themes ?? {})

	const rawLookup = new Map(
		Object.keys(rawColors).map(key => [key.toLowerCase(), rawColors[key]]),
	)
	const semanticLookup = new Map(
		Object.keys(semanticColors).map(key => [
			key.toLowerCase(),
			semanticColors[key],
		]),
	)

	const addValue = (value: unknown) => {
		if (typeof value !== 'string') return
		const hex = normalizeHex(value)
		if (hex) values.add(hex)
	}

	const addSemantic = (semantic: any) => {
		if (!semantic || !internal?.isSemanticColor?.(semantic)) return
		const name = internal.getSemanticColorName?.(semantic)
		if (typeof name === 'string') names.add(name.toLowerCase())
		for (const theme of themes) {
			try {
				addValue(internal.resolveSemanticColor(theme, semantic))
			} catch {}
		}
	}

	const matchesSemantic = (semantic: any): boolean => {
		if (!semantic || !internal?.isSemanticColor?.(semantic)) return false

		const name = internal.getSemanticColorName?.(semantic)
		if (typeof name === 'string' && names.has(name.toLowerCase())) return true

		for (const theme of themes) {
			try {
				const hex = normalizeHex(internal.resolveSemanticColor(theme, semantic))
				if (hex && values.has(hex)) return true
			} catch {}
		}

		return false
	}

	for (const input of colors) {
		if (typeof input === 'string') {
			const name = input.trim()
			const lower = name.toLowerCase()

			const raw = rawLookup.get(lower)
			if (raw !== undefined) {
				names.add(lower)
				addValue(raw)
			}

			const semantic = semanticLookup.get(lower)
			if (semantic !== undefined) {
				names.add(lower)
				addSemantic(semantic)
			}

			const hex = normalizeHex(name)
			if (hex) values.add(hex)
			continue
		}

		if (input && typeof input === 'object') addSemantic(input)
	}

	return (value: unknown) => {
		if (typeof value === 'string') {
			const hex = normalizeHex(value)
			if (hex && values.has(hex)) return true
			return names.has(value.trim().toLowerCase())
		}

		if (value && typeof value === 'object') return matchesSemantic(value)

		return false
	}
}

function semanticName(value: Record<PropertyKey, any>): string | undefined {
	try {
		const internal = (Tokens as any)?.default?.internal
		if (internal?.isSemanticColor?.(value))
			return internal.getSemanticColorName?.(value)
	} catch {}
	return undefined
}

// #endregion

/** Resolve a style color value (string, semantic token or ARGB number) to hex. */
export function resolveColorValue(value: unknown): string | undefined {
	if (typeof value === 'string') return value
	if (typeof value === 'number') {
		const argb = value >>> 0
		const hex = argb.toString(16).padStart(8, '0').toLowerCase()
		return `#${hex.slice(2)}${hex.slice(0, 2)}`
	}
	if (!value || typeof value !== 'object') return undefined

	try {
		const tokens = (Tokens as any)?.default
		const internal = tokens?.internal
		if (!internal?.isSemanticColor?.(value)) return undefined

		const themes = Object.values(tokens?.themes ?? {}) as any[]
		const preferred = (tokens?.themes as any)?.DARK
		if (preferred) themes.unshift(preferred)

		for (const theme of themes) {
			try {
				const resolved = internal.resolveSemanticColor(theme, value)
				if (typeof resolved === 'string') return resolved
			} catch {}
		}
	} catch {}

	return undefined
}

/** Read and resolve `style.backgroundColor`. */
export function getBackgroundColor(style: unknown): string | undefined {
	if (!style) return undefined
	try {
		const flat = ReactNative.StyleSheet.flatten(style as any)
		return resolveColorValue(flat?.backgroundColor)
	} catch {
		return undefined
	}
}

// #region Module (export) filters

/**
 * Filter modules whose exports contain a color equal to `color` (including
 * inside style objects). Useful with `getModules` / `lookupModule`.
 */
export const withExportColor = createFilterGenerator<
	[color: ColorInput, depth?: number]
>(
	([color, depth], _id, exports) => {
		const matches = createColorMatcher([color])
		return scanValue(exports, value => matches(value), depth ?? 5)
	},
	([color]) =>
		`find.exportColor(${
			typeof color === 'string' ? color : (semanticName(color) ?? '[object]')
		})`,
	FilterScopes.Initialized,
)

/** Generic module filter: match if any export value passes `predicate`. */
export const withExportMatching = createFilterGenerator<
	[predicate: (value: unknown, key?: string) => boolean, depth?: number]
>(
	([predicate, depth], _id, exports) =>
		scanValue(exports, predicate, depth ?? 5),
	() => 'find.exportMatch',
	FilterScopes.Initialized,
)

// #endregion

// #region Utils

/** Walk an arbitrary export tree and test each value. */
export function scanValue(
	value: unknown,
	predicate: (value: unknown, key?: string) => boolean,
	depth = 5,
	seen = new WeakSet<object>(),
): boolean {
	if (depth < 0) return false
	if (predicate(value)) return true
	if (value === null || typeof value !== 'object') return false
	if (seen.has(value as object)) return false
	seen.add(value as object)

	if (Array.isArray(value)) {
		for (const item of value)
			if (scanValue(item, predicate, depth - 1, seen)) return true
		return false
	}

	// React elements have cyclic props; their content is not a color/style table.
	if ('$$typeof' in (value as Record<string, unknown>)) return false

	for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
		if (key === 'children') continue
		if (predicate(item, key)) return true
		if (scanValue(item, predicate, depth - 1, seen)) return true
	}

	return false
}

const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

/** Normalize hex colors to lowercase, expanding short forms. */
function normalizeHex(value: string): string | undefined {
	const hex = value.trim().toLowerCase()
	if (!HEX_COLOR.test(hex)) return undefined

	const digits = hex.slice(1)
	if (digits.length === 3 || digits.length === 4)
		return `#${digits
			.split('')
			.map(digit => digit + digit)
			.join('')}`

	return hex
}

function flattenStyles(style: unknown): Array<Record<string, any>> {
	if (!style) return []
	try {
		const flat = ReactNative.StyleSheet.flatten(style as any)
		return flat && typeof flat === 'object' ? [flat as Record<string, any>] : []
	} catch {
		return []
	}
}

// #endregion
