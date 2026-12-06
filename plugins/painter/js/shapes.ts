/**
 * Shape (corner radius) patching for rendered elements.
 *
 * Use this to retheme Discord's corners without touching every component, such
 * as snapping to a custom shape scale, sharper cards, or fully rounded buttons.
 *
 * @example Snap corners to a custom shape scale
 * ```ts
 * const cleanup = color.shapes.apply({ steps: [0, 4, 8, 12, 16] })
 * ```
 *
 * @example Rounded everything except pills
 * ```ts
 * color.shapes.apply({ scale: 1.5 })
 * ```
 *
 * @example Target only elements using a color
 * ```ts
 * color.shapes.apply(
 *   { fixed: 28 },
 *   { filter: color.filters.withBackgroundColor('BACKGROUND_BASE_LOW') },
 * )
 * ```
 */
import { ReactNative } from '@valenced/react'
import { createElementFilter } from './filters'
import { patchElements } from './finders'
import type { ElementFilter, ElementInfo } from './filters'
import type { FindElementsOptions } from './finders'

/** Every corner radius prop React Native supports. */
export const RADIUS_KEYS = [
	'borderRadius',
	'borderTopLeftRadius',
	'borderTopRightRadius',
	'borderBottomLeftRadius',
	'borderBottomRightRadius',
	'borderStartStartRadius',
	'borderStartEndRadius',
	'borderEndStartRadius',
	'borderEndEndRadius',
	'borderTopStartRadius',
	'borderTopEndRadius',
	'borderBottomStartRadius',
	'borderBottomEndRadius',
] as const

export type RadiusKey = (typeof RADIUS_KEYS)[number]

/** Radii above this are treated as pills/circles and left alone. */
export const DEFAULT_PILL_THRESHOLD = 500

export interface ShapeProfile {
	/** Multiply numeric radii. @default 1 */
	scale?: number
	/** Add dp to numeric radii. @default 0 */
	offset?: number
	/** Replace every radius with this value, including pills. */
	fixed?: number | string
	/** Replace every radius with a percentage, such as `50` for circles. */
	percent?: number
	/** Quantize numeric radii to the nearest step. */
	steps?: readonly number[]
	/** Only transform numeric radii inside this inclusive range. */
	range?: readonly [number, number]
	/** Round transformed radii to whole dp. @default false */
	round?: boolean
	/** Values at or above this are treated as pills. @default 500 */
	pillThreshold?: number
	/** Minimum numeric radius in dp. */
	min?: number
	/** Maximum numeric radius in dp. */
	max?: number
	/** Set `borderCurve`; `continuous` gives iOS squircle corners. */
	continuous?: boolean
	/** Only change these radius props. */
	keys?: readonly RadiusKey[]
}

export type ShapeTransform = (
	radius: number | string,
	key: RadiusKey,
	info: ElementInfo,
) => number | string | undefined

export interface ShapePatchOptions extends FindElementsOptions {
	/** Only patch matching elements. Defaults to elements with any radius. */
	filter?: ElementFilter
	/** Which props hold styles. Defaults to `style` and props ending in `Style`. */
	styleProps?: (prop: string) => boolean
}

interface ShapeCache {
	objects: WeakMap<object, unknown>
	numbers: Map<number, unknown>
}

/** Default style prop matcher: `style`, `contentContainerStyle`, … */
export function isShapeStyleProp(prop: string): boolean {
	return prop === 'style' || prop.endsWith('Style')
}

/** Whether a style prop contains any radius value. */
export function hasShapeRadius(
	style: unknown,
	keys: ReadonlySet<string> = new Set(RADIUS_KEYS),
): boolean {
	if (style == null || style === false) return false

	if (typeof style === 'number') {
		const flat = flattenRegistered(style)
		return !!flat && hasShapeRadius(flat, keys)
	}

	if (Array.isArray(style)) {
		return style.some(item => hasShapeRadius(item, keys))
	}

	// Function values are style callbacks/worklets, not style objects. Wrapping
	// a worklet strips its metadata, so leave them alone.
	if (typeof style === 'function') return false
	if (typeof style !== 'object') return false
	if (!isPlainStyleObject(style)) return false

	for (const key of keys) {
		if (key in (style as Record<string, unknown>)) return true
	}
	return false
}

/**
 * Build a corner transformer from a {@link ShapeProfile}. Exported so themes
 * can compose it with their own filters or apply it manually.
 */
export function createShapeTransform(
	profile: ShapeProfile = {},
): ShapeTransform {
	const scale = profile.scale ?? 1
	const offset = profile.offset ?? 0
	const steps = profile.steps ? [...profile.steps].sort((a, b) => a - b) : []
	const pillThreshold = profile.pillThreshold ?? DEFAULT_PILL_THRESHOLD
	const allowed = profile.keys ? new Set<string>(profile.keys) : undefined
	const range = profile.range

	return (radius, key) => {
		if (allowed && !allowed.has(key)) return undefined
		if (
			range &&
			typeof radius === 'number' &&
			(radius < range[0] || radius > range[1])
		)
			return undefined

		if (profile.fixed !== undefined) {
			return profile.fixed === radius ? undefined : profile.fixed
		}

		if (profile.percent !== undefined) {
			const value = `${clamp(profile.percent, 0, 100)}%`
			return value === radius ? undefined : value
		}

		if (typeof radius === 'string') {
			// Percentages are already relative; leave them for `percent`.
			return undefined
		}

		if (!Number.isFinite(radius)) return undefined
		if (radius >= pillThreshold) return undefined

		let value = radius * scale + offset

		if (steps.length > 0) {
			value = nearestStep(value, steps)
		}

		value = Math.max(profile.min ?? 0, value)
		if (profile.max !== undefined) value = Math.min(profile.max, value)

		value = profile.round ? Math.round(value) : Math.round(value * 100) / 100
		return value === radius ? undefined : value
	}
}

/** Patch corners of matching elements with a profile or custom transform. */
export function patchShapes(
	profile: ShapeProfile | ShapeTransform = {},
	options: ShapePatchOptions = {},
): () => void {
	const transform =
		typeof profile === 'function' ? profile : createShapeTransform(profile)
	const shape = typeof profile === 'function' ? {} : profile
	const keys = new Set<string>(shape.keys ?? RADIUS_KEYS)
	const styleProps = options.styleProps ?? isShapeStyleProp
	// Profiles only depend on the radius and key, so their results are safe to
	// reuse across elements. Custom transforms may inspect element props.
	const cache: ShapeCache | undefined =
		typeof profile === 'function'
			? undefined
			: {
					objects: new WeakMap(),
					numbers: new Map(),
				}

	const filter =
		options.filter ??
		createElementFilter('find.shapeRadius', info =>
			Object.keys(info.props).some(
				prop => styleProps(prop) && hasShapeRadius(info.props[prop], keys),
			),
		)

	return patchElements(
		filter,
		info =>
			transformShapes(
				info,
				transform,
				keys,
				shape.continuous === true,
				styleProps,
				cache,
			) ?? undefined,
		options,
	)
}

/** Transform shape style props on one element. */
export function transformShapes(
	info: ElementInfo,
	transform: ShapeTransform,
	keys: ReadonlySet<string> = new Set(RADIUS_KEYS),
	continuous = false,
	styleProps: (prop: string) => boolean = isShapeStyleProp,
	cache?: ShapeCache,
): Record<string, any> | undefined {
	let next: Record<string, any> | undefined

	for (const prop of Object.keys(info.props)) {
		if (!styleProps(prop)) continue

		let result: unknown
		try {
			result = transformStyle(
				info.props[prop],
				transform,
				info,
				keys,
				continuous,
				cache,
			)
		} catch {
			// Never let an unexpected style shape crash the render tree.
			continue
		}
		if (result === undefined) continue

		next ??= { ...info.props }
		next[prop] = result
	}

	return next
}

/** Shape presets, ready to pass to {@link patchShapes} / {@link applyShapes}. */
export function shapeProfile(
	preset: 'sharp' | 'soft' | 'rounded' | 'pill',
	overrides: ShapeProfile = {},
): ShapeProfile {
	switch (preset) {
		case 'sharp':
			return { fixed: 0, ...overrides }
		case 'soft':
			return { scale: 1.35, ...overrides }
		case 'rounded':
			return { scale: 2, ...overrides }
		case 'pill':
			return { fixed: 9999, ...overrides }
	}
}

let activeShapes: (() => void) | undefined

/**
 * Apply a shape profile and remove the previous one. This is the convenient
 * live controller used by settings UIs.
 */
export function applyShapes(
	profile: ShapeProfile | ShapeTransform = {},
	options: ShapePatchOptions = {},
): () => void {
	activeShapes?.()
	const cleanup = patchShapes(profile, options)
	activeShapes = cleanup

	return () => {
		if (activeShapes === cleanup) activeShapes = undefined
		cleanup()
	}
}

/** Remove the profile installed by {@link applyShapes}. */
export function clearShapes(): void {
	const cleanup = activeShapes
	activeShapes = undefined
	cleanup?.()
}

// #region Internals

const flattenedStyles = new Map<number, Record<string, any> | undefined>()

function flattenRegistered(id: number): Record<string, any> | undefined {
	if (flattenedStyles.has(id)) return flattenedStyles.get(id)

	let flat: any
	try {
		flat = ReactNative.StyleSheet.flatten(id as any)
	} catch {
		flat = undefined
	}

	const value =
		flat && typeof flat === 'object' ? (flat as Record<string, any>) : undefined
	flattenedStyles.set(id, value)
	return value
}

function transformStyle(
	style: unknown,
	transform: ShapeTransform,
	info: ElementInfo,
	keys: ReadonlySet<string>,
	continuous: boolean,
	cache?: ShapeCache,
): unknown {
	if (style == null || style === false) return undefined

	// Style callbacks and Reanimated worklets must keep their original identity.
	if (typeof style === 'function') return undefined

	if (typeof style === 'number') {
		if (cache?.numbers.has(style)) return cache.numbers.get(style)

		let result: unknown
		const flat = flattenRegistered(style)
		if (!flat || !hasShapeRadius(flat, keys)) result = undefined
		else {
			try {
				result = transformStyleObject(flat, transform, info, keys, continuous)
			} catch {
				result = undefined
			}
		}

		cache?.numbers.set(style, result)
		return result
	}

	if (Array.isArray(style)) {
		if (cache?.objects.has(style)) return cache.objects.get(style)

		let changed = false
		const next = style.map(item => {
			const result = transformStyle(
				item,
				transform,
				info,
				keys,
				continuous,
				cache,
			)
			if (result === undefined) return item
			changed = true
			return result
		})
		const result = changed ? next : undefined
		cache?.objects.set(style, result)
		return result
	}

	if (typeof style !== 'object') return undefined
	if (isOpaqueStyle(style) || !isPlainStyleObject(style)) return undefined
	if (cache?.objects.has(style)) return cache.objects.get(style)

	let result: unknown
	try {
		result = transformStyleObject(
			style as Record<string, any>,
			transform,
			info,
			keys,
			continuous,
		)
	} catch {
		result = undefined
	}

	cache?.objects.set(style, result)
	return result
}

function transformStyleObject(
	style: Record<string, any>,
	transform: ShapeTransform,
	info: ElementInfo,
	keys: ReadonlySet<string>,
	continuous: boolean,
): Record<string, any> | undefined {
	let next: Record<string, any> | undefined
	let hasRadius = false

	for (const key of keys) {
		if (!(key in style)) continue
		hasRadius = true

		const value = style[key]
		if (typeof value !== 'number' && typeof value !== 'string') continue

		const transformed = transform(value, key as RadiusKey, info)
		if (transformed === undefined || transformed === value) continue

		next ??= { ...style }
		next[key] = transformed
	}

	if (continuous && hasRadius && style.borderCurve !== 'continuous') {
		next ??= { ...style }
		next.borderCurve = 'continuous'
	}

	return next
}

function isOpaqueStyle(value: object): boolean {
	return (
		'__getValue' in value ||
		'__getAnimatedValue' in value ||
		'addListener' in value
	)
}

/** Only clone plain style objects; proxies and class instances can be stateful. */
function isPlainStyleObject(value: object): boolean {
	try {
		const proto = Object.getPrototypeOf(value)
		if (proto !== Object.prototype && proto !== null) return false
		return Object.getOwnPropertySymbols(value).length === 0
	} catch {
		return false
	}
}

function nearestStep(value: number, steps: number[]): number {
	let best = steps[0]!
	let bestDistance = Math.abs(value - best)

	for (const step of steps) {
		const distance = Math.abs(value - step)
		if (distance <= bestDistance) {
			best = step
			bestDistance = distance
		}
	}

	return best
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), max)
}

// #endregion
