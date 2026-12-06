/**
 * Element finders/patching and module finders.
 *
 * Filters live in `color.filters`, matching Valence's split between filters and
 * finders. Element finders operate on rendered elements; module finders use
 * Valence's `getModules`.
 *
 * @example Find elements that use a color
 * ```ts
 * const unsub = color.finders.findElements(
 *   color.filters.withColor('rgba(38, 39, 50, 0.65)'),
 *   ({ type, props }) => console.log(type, props),
 * )
 * ```
 */
import { getModules } from '@valenced/modules/finders'
import { after, before } from '@valenced/patcher'
import { React, ReactJSXRuntime } from '@valenced/react'
import { withExportColor } from './filters'
import type { GetModulesOptions } from '@valenced/modules/finders'
import type { ReactElement } from 'react'
import type { ColorInput, ElementFilter, ElementInfo } from './filters'

// #region Element finders and patching

export interface FindElementsOptions {
	/** Stop after this many matches. */
	max?: number
	/** Also watch `React.createElement` (default: true). */
	createElement?: boolean
	/** Watch the JSX runtime (default: true). */
	jsx?: boolean
}

/** Find rendered elements matching a filter, as they are created. */
export function findElements(
	filter: ElementFilter,
	callback: (info: ElementInfo) => void,
	options: FindElementsOptions = {},
): () => void {
	return watchElements(filter, callback, options)
}

/** Find the first rendered element matching a filter. Returns an unsubscribe. */
export function findElement(
	filter: ElementFilter,
	callback: (info: ElementInfo) => void,
	options: Omit<FindElementsOptions, 'max'> = {},
): () => void {
	return findElements(filter, callback, { ...options, max: 1 })
}

/** Modify props of matching elements before they are created. */
export function patchElements(
	filter: ElementFilter,
	patch: (info: ElementInfo) => Record<string, any> | null | undefined,
	options: FindElementsOptions = {},
): () => void {
	let count = 0

	const shouldRun = () => options.max == null || count < options.max

	const handleJSX = (args: any[]) => {
		if (!shouldRun()) return args
		const info: ElementInfo = {
			type: args[0],
			props: args[1] ?? {},
			key: args[2],
			runtime: 'jsx',
		}
		if (!filter(info)) return args
		const next = patch(info)
		if (next && typeof next === 'object') {
			count++
			args[1] = next
		}
		return args
	}

	const handleCreateElement = (args: any[]) => {
		if (!shouldRun()) return args
		const info: ElementInfo = {
			type: args[0],
			props: args[1] ?? {},
			key: args[1]?.key,
			runtime: 'createElement',
		}
		if (!filter(info)) return args
		const next = patch(info)
		if (next && typeof next === 'object') {
			count++
			args[1] = next
		}
		return args
	}

	return subscribeHooks(options, handleJSX, handleCreateElement, undefined)
}

/** Replace matching elements after they are created. */
export function mapElements(
	filter: ElementFilter,
	mapper: (element: ReactElement, info: ElementInfo) => ReactElement | null,
	options: FindElementsOptions = {},
): () => void {
	let count = 0
	let applying = false

	const run = (element: ReactElement, info: ElementInfo) => {
		if (applying) return element
		if (options.max != null && count >= options.max) return element
		if (!filter(info)) return element

		count++
		applying = true
		try {
			return mapper(element, info)
		} finally {
			applying = false
		}
	}

	const handle = (element: ReactElement) => {
		const info: ElementInfo = {
			type: (element as any)?.type,
			props: (element as any)?.props ?? {},
			key: (element as any)?.key,
			runtime: 'jsx',
		}
		return run(element, info)
	}

	return subscribeHooks(options, undefined, undefined, handle)
}

/** Replace matching elements with a constant element (or remove with `null`). */
export function replaceElements(
	filter: ElementFilter,
	replacement: ReactElement | null,
	options: FindElementsOptions = {},
): () => void {
	return mapElements(filter, () => replacement, options)
}

// #endregion

// #region Module finders

/** Find modules whose exports contain `color`. */
export function findModulesWithColor(
	color: ColorInput,
	callback: (exports: any, id: number) => void,
	options?: GetModulesOptions,
): () => void {
	return options
		? getModules(withExportColor(color), callback, options)
		: getModules(withExportColor(color), callback)
}

// #endregion

// #region Utils

function subscribeHooks(
	options: FindElementsOptions,
	beforeJSXHook?: (args: any[]) => any[],
	beforeCreateElementHook?: (args: any[]) => any[],
	afterHook?: (element: ReactElement) => any,
): () => void {
	const unsubs: Array<() => void> = []
	const watchJSX = options.jsx !== false
	const watchCreateElement = options.createElement !== false

	if (watchJSX) {
		if (beforeJSXHook) {
			unsubs.push(before(ReactJSXRuntime, 'jsx', beforeJSXHook as any))
			unsubs.push(before(ReactJSXRuntime, 'jsxs', beforeJSXHook as any))
		}
		if (afterHook) {
			unsubs.push(after(ReactJSXRuntime, 'jsx', afterHook as any))
			unsubs.push(after(ReactJSXRuntime, 'jsxs', afterHook as any))
		}
	}

	if (watchCreateElement) {
		if (beforeCreateElementHook)
			unsubs.push(
				before(React, 'createElement', beforeCreateElementHook as any),
			)
		if (afterHook) unsubs.push(after(React, 'createElement', afterHook as any))
	}

	return () => {
		for (const unsub of unsubs) unsub()
	}
}

function watchElements(
	filter: ElementFilter,
	callback: (info: ElementInfo) => void,
	options: FindElementsOptions,
): () => void {
	let count = 0
	const shouldRun = () => options.max == null || count < options.max

	const handleJSX = (args: any[]) => {
		if (!shouldRun()) return args
		const info: ElementInfo = {
			type: args[0],
			props: args[1] ?? {},
			key: args[2],
			runtime: 'jsx',
		}
		if (filter(info)) {
			count++
			callback(info)
		}
		return args
	}

	const handleCreateElement = (args: any[]) => {
		if (!shouldRun()) return args
		const info: ElementInfo = {
			type: args[0],
			props: args[1] ?? {},
			key: args[1]?.key,
			runtime: 'createElement',
		}
		if (filter(info)) {
			count++
			callback(info)
		}
		return args
	}

	return subscribeHooks(options, handleJSX, handleCreateElement, undefined)
}

// #endregion
