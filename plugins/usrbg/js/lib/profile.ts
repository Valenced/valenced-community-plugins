import { lookupModule, waitForModules } from '@valenced/modules/finders'
import {
	createFilterGenerator,
	FilterScopes,
	withName,
} from '@valenced/modules/finders/filters'

/** The parts of Discord's `DisplayProfile` record USRBG needs. */
export interface DisplayProfile {
	userId?: string
	banner?: string | null
	getBannerURL?: (options: {
		canAnimate?: boolean
		size?: number
	}) => string | null
	getPreviewBanner?: (...args: unknown[]) => unknown
	hasPremiumCustomization?: () => boolean
}

export interface DisplayProfileModule {
	ctor: new (...args: never[]) => DisplayProfile
	id: number
	how: 'prototype' | 'name' | 'watched'
}

function constructorOf(value: unknown): unknown {
	return value && typeof value === 'object' && 'default' in value
		? (value as { default: unknown }).default
		: value
}

function prototypeOf(value: unknown): Record<string, unknown> | undefined {
	const candidate = constructorOf(value)
	return candidate && typeof candidate === 'function'
		? (candidate as { prototype?: Record<string, unknown> }).prototype
		: undefined
}

export const DISPLAY_PROFILE_FILTER_KEY =
	'fyrek1d.usrbg.displayProfile(getBannerURL,getPreviewBanner).v1'

export const withDisplayProfilePrototype = createFilterGenerator<[]>(
	(_args, _id, exports) => {
		const prototype = prototypeOf(exports)
		return (
			typeof prototype?.getBannerURL === 'function' &&
			typeof prototype.getPreviewBanner === 'function'
		)
	},
	() => DISPLAY_PROFILE_FILTER_KEY,
	FilterScopes.Initialized,
)

function displayProfileCtor(
	candidate: unknown,
): DisplayProfileModule['ctor'] | null {
	const ctor = constructorOf(candidate)
	if (typeof ctor !== 'function') return null

	const prototype = (ctor as { prototype?: Record<string, unknown> }).prototype
	if (
		typeof prototype?.getBannerURL !== 'function' ||
		typeof prototype.getPreviewBanner !== 'function'
	)
		return null

	return ctor as DisplayProfileModule['ctor']
}

/** Locates Discord's DisplayProfile by prototype, then by class name. */
export function findDisplayProfile(): DisplayProfileModule | null {
	const [byPrototype, prototypeId] = lookupModule(
		withDisplayProfilePrototype(),
		{ cached: false },
	)

	const prototypeCtor = displayProfileCtor(byPrototype)
	if (prototypeCtor)
		return {
			ctor: prototypeCtor,
			id: prototypeId!,
			how: 'prototype',
		}

	const [byName, nameId] = lookupModule(withName('DisplayProfile'), {
		cached: false,
	})

	const nameCtor = displayProfileCtor(byName)
	if (nameCtor)
		return {
			ctor: nameCtor,
			id: nameId!,
			how: 'name',
		}

	return null
}

/** Finds DisplayProfile now, or waits until Discord initialises it. */
export function watchDisplayProfile(
	onFound: (found: DisplayProfileModule) => void,
): () => void {
	const found = findDisplayProfile()
	if (found) {
		onFound(found)
		return () => {}
	}

	let stopped = false
	let unsubscribe = () => {}
	const filter = withDisplayProfilePrototype().or(withName('DisplayProfile'))

	unsubscribe = waitForModules(filter, (exports, id) => {
		if (stopped) return
		const ctor = displayProfileCtor(exports)
		if (!ctor) return

		stopped = true
		unsubscribe()
		onFound({ ctor, id, how: 'watched' })
	})

	return () => {
		stopped = true
		unsubscribe()
	}
}
