import { lookupModule, waitForModules } from '@valenced/modules/finders'
import {
	createFilterGenerator,
	FilterScopes,
	withName,
} from '@valenced/modules/finders/filters'

/** The parts of Discord's `DisplayProfile` record this plugin reads. */
export interface DisplayProfile {
	userId?: string
	bio?: string | null
	themeColors?: number[] | null
	_userProfile?: { bio?: string | null; themeColors?: number[] | null }
	canUsePremiumProfileCustomization?: boolean
	canEditThemes?: boolean
	hasThemeColors?: () => boolean
	getPreviewThemeColors?: (pending?: unknown) => number[] | null | undefined
	getBannerURL?: (options: {
		canAnimate?: boolean
		size?: number
	}) => string | null
	getPreviewBio?: (pending?: unknown) => unknown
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
	'fyrek1d.displayProfile(getPreviewThemeColors,getBannerURL).v1'

/**
 * Finds the class by the methods on its prototype. This survives minification
 * and is the same anchor used by the mobile USRBG/FakeProfileThemes ports.
 */
export const withDisplayProfilePrototype = createFilterGenerator<[]>(
	(_args, _id, exports) => {
		const prototype = prototypeOf(exports)
		return (
			typeof prototype?.getPreviewThemeColors === 'function' &&
			typeof prototype.getBannerURL === 'function'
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
		typeof prototype?.getPreviewThemeColors !== 'function' ||
		typeof prototype.getBannerURL !== 'function'
	)
		return null

	return ctor as DisplayProfileModule['ctor']
}

/**
 * Locates Discord's DisplayProfile. Tries the structural filter first, then
 * the class name. Returns `null` rather than guessing at another module.
 */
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

/**
 * Finds DisplayProfile now, or waits until Discord initialises it. The start
 * lifecycle runs before some Discord modules load, so the class is often only
 * available once the profile screen is first opened.
 */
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

/** Reads the raw bio from either the record or its backing profile. */
export function profileBio(profile: DisplayProfile): string | null | undefined {
	return profile.bio ?? profile._userProfile?.bio
}

/** Reads real Nitro colours from either the record or its backing profile. */
export function profileThemeColors(
	profile: DisplayProfile,
): number[] | null | undefined {
	return profile.themeColors ?? profile._userProfile?.themeColors
}
