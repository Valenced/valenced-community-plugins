import { Tokens } from '@valenced/discord/common/tokens'
import { callNativeMethod } from '@valenced/modules/native'
import { instead } from '@valenced/patcher'
import { ReactNative } from '@valenced/react'
import SettingsComponent from './settings'
import { DefaultSettings } from './shared'
import type { ElementInfo, ShapeTransform } from '../../../plugins/painter/js'
import type { Settings, ShapePreset } from './shared'

declare module '@valenced/modules/native' {
	interface NativeMethods {
		'shapecord.setRoundedProfiles': [[enabled: string], null]
	}
}

const PillRadius = 9999

interface PresetConfig {
	barRadius: number
	chatBarRadius: number
	toastRadius: number
	inputRadius: number
	roundRadius: number
	checkboxRadius: number
	guildItemRadius: number
	fabRadius: 'pill' | number
	softScale: number
	softMax: number
	squarify: boolean
}

const presets: Record<ShapePreset, PresetConfig> = {
	circle: {
		barRadius: PillRadius,
		chatBarRadius: 32,
		toastRadius: PillRadius,
		inputRadius: 16,
		roundRadius: PillRadius,
		checkboxRadius: 2,
		guildItemRadius: PillRadius,
		fabRadius: 'pill',
		softScale: 1.25,
		softMax: 24,
		squarify: false,
	},
	square: {
		barRadius: 4,
		chatBarRadius: 4,
		toastRadius: 4,
		inputRadius: 4,
		roundRadius: 4,
		checkboxRadius: 0,
		guildItemRadius: 4,
		fabRadius: 4,
		softScale: 1,
		softMax: 8,
		squarify: true,
	},
}

function resolvePreset(value: unknown): ShapePreset {
	return value === 'square' ? value : 'circle'
}

function mobileToken(name: string): any {
	try {
		const modules = (Tokens as any)?.default?.modules
		if (!modules) return undefined

		const direct = modules.mobile?.[name]
		if (direct) return direct

		for (const group of Object.values(modules)) {
			const token = (group as any)?.[name]
			if (token) return token
		}
	} catch {}
	return undefined
}

const styleCache = new WeakMap<object, Record<string, any>[]>()

function flatStyle(value: unknown): Record<string, any> | undefined {
	if (typeof value === 'number') {
		try {
			const flat = ReactNative.StyleSheet.flatten(value as any)
			if (flat && typeof flat === 'object') return flat as Record<string, any>
		} catch {}
		return undefined
	}

	if (!value || typeof value !== 'object' || Array.isArray(value))
		return undefined

	try {
		const proto = Object.getPrototypeOf(value)
		if (proto === Object.prototype || proto === null)
			return value as Record<string, any>
	} catch {}

	return undefined
}

function styleObjects(info: ElementInfo): Record<string, any>[] {
	if (styleCache.has(info)) return styleCache.get(info)!

	const result: Record<string, any>[] = []
	const visit = (value: unknown) => {
		if (value == null || value === false) return
		if (Array.isArray(value)) {
			for (const item of value) visit(item)
			return
		}
		const flat = flatStyle(value)
		if (flat) result.push(flat)
	}

	visit(info.props.style)
	styleCache.set(info, result)
	return result
}

function isRadiusKey(key: string): boolean {
	return key.startsWith('border') && key.endsWith('Radius')
}

function isQuestsBar(style: Record<string, any>): boolean {
	return (
		style.flexDirection === 'row' &&
		style.borderWidth === 1 &&
		style.backgroundColor !== undefined
	)
}

function isYouBar(style: Record<string, any>): boolean {
	return (
		typeof style.borderTopLeftRadius === 'number' &&
		typeof style.borderBottomLeftRadius === 'number' &&
		style.borderTopLeftRadius === style.borderBottomLeftRadius &&
		style.borderTopLeftRadius >= 16
	)
}

function isBarGradient(style: Record<string, any>): boolean {
	return (
		style.position === 'absolute' &&
		style.top === 0 &&
		style.left === 0 &&
		style.right === 0 &&
		style.bottom === 0 &&
		style.color !== undefined
	)
}

function isToast(style: Record<string, any>): boolean {
	return (
		style.flexDirection === 'row' &&
		style.backgroundColor !== undefined &&
		typeof style.borderRadius === 'number' &&
		style.borderRadius >= 8 &&
		(style.padding !== undefined || style.paddingVertical !== undefined) &&
		(style.maxWidth !== undefined ||
			style.gap !== undefined ||
			style.paddingRight !== undefined)
	)
}

function isToastBorder(style: Record<string, any>): boolean {
	return (
		style.position === 'absolute' &&
		style.top === 0 &&
		style.left === 0 &&
		style.right === 0 &&
		style.bottom === 0 &&
		style.borderWidth === 1 &&
		typeof style.borderRadius === 'number' &&
		style.borderRadius >= 8
	)
}

function isSwitchKnob(style: Record<string, any>): boolean {
	return (
		typeof style.width === 'number' &&
		style.width === style.height &&
		style.width >= 12 &&
		style.width <= 32 &&
		style.alignItems === 'center' &&
		style.justifyContent === 'center' &&
		style.overflow !== 'hidden' &&
		typeof style.borderRadius === 'number'
	)
}

function isReactionEmojiButton(style: Record<string, any>): boolean {
	return (
		typeof style.width === 'number' &&
		style.width === style.height &&
		style.width >= 24 &&
		style.width <= 64 &&
		style.alignItems === 'center' &&
		style.justifyContent === 'center' &&
		style.overflow === 'hidden' &&
		typeof style.borderRadius === 'number'
	)
}

function isFloatingActionButton(style: Record<string, any>): boolean {
	return (
		typeof style.minWidth === 'number' &&
		style.minWidth >= 32 &&
		style.minWidth === style.minHeight &&
		style.padding === 0
	)
}

function isChatBar(style: Record<string, any>): boolean {
	return (
		style.flexDirection === 'column' &&
		style.overflow === 'hidden' &&
		style.borderWidth === 1
	)
}

function createShapeTransform(getConfig: () => PresetConfig): ShapeTransform {
	return (radius, key, info) => {
		if (typeof radius !== 'number' || !Number.isFinite(radius)) return undefined

		const config = getConfig()
		const { squarify } = config
		const styles = styleObjects(info)

		if (isRadiusKey(key)) {
			if (styles.some(style => isYouBar(style) || isQuestsBar(style)))
				return config.barRadius

			if (key !== 'borderRadius')
				return squarify ? Math.min(radius, 4) : undefined
		} else {
			return undefined
		}

		if (!squarify && styles.some(isReactionEmojiButton)) return PillRadius

		if (styles.some(isSwitchKnob)) return squarify ? 3 : undefined

		const fab = styles.find(isFloatingActionButton)
		if (fab) {
			const size = Math.max(fab.minWidth, fab.minHeight) / 2
			return config.fabRadius === 'pill'
				? size
				: Math.min(size, config.fabRadius)
		}

		if (styles.some(isChatBar)) return config.chatBarRadius

		if (radius <= 0) return undefined

		if (squarify) {
			return Math.min(radius, 4)
		}

		if (radius >= config.softMax) return undefined
		return Math.min(config.softMax, Math.round(radius * config.softScale))
	}
}

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: DefaultSettings,
	},
	async start({ cleanup, jsonStorage, unscoped }) {
		let preset: ShapePreset
		try {
			preset = resolvePreset((await jsonStorage.get()).preset)
		} catch {
			preset = resolvePreset(jsonStorage.cache?.preset)
		}

		const getConfig = () => presets[preset]

		try {
			void callNativeMethod('shapecord.setRoundedProfiles', [
				preset === 'square' ? '1' : '0',
			]).catch(() => {})
		} catch {}

		const patchToken = (name: string, getValue: () => number) => {
			const token = mobileToken(name)
			if (token && typeof token.resolve === 'function')
				cleanup(instead(token, 'resolve', getValue))
		}

		patchToken('YOU_BAR_BORDER_RADIUS', () => getConfig().barRadius)
		patchToken(
			'GUILD_ITEM_SELECTED_BORDER_RADIUS',
			() => getConfig().guildItemRadius,
		)
		patchToken(
			'CHAT_INPUT_FLOATING_BORDER_RADIUS',
			() => getConfig().chatBarRadius,
		)
		patchToken('INPUT_FIELD_RADIUS_SM', () => getConfig().inputRadius)
		patchToken('INPUT_FIELD_RADIUS_MD', () => getConfig().inputRadius)
		patchToken('INPUT_FIELD_RADIUS_LG', () => getConfig().inputRadius)
		patchToken('INPUT_FIELD_ROUND_RADIUS', () => getConfig().roundRadius)
		patchToken(
			'CONTROL_CHECKBOX_BORDER_RADIUS',
			() => getConfig().checkboxRadius,
		)

		const color = unscoped.color
		if (!color) return

		const { shapes, finders, filters } = color
		if (!shapes) return

		cleanup(shapes.patchShapes(createShapeTransform(getConfig)))

		if (!finders || !filters) return

		const patchRadius = (
			name: string,
			predicate: (style: Record<string, any>) => boolean,
			getRadius: () => number,
		) => {
			const filter = filters.createElementFilter(`shapecord.${name}`, info =>
				styleObjects(info).some(predicate),
			)
			cleanup(
				finders.patchElements(filter, info => ({
					...info.props,
					style: [info.props.style, { borderRadius: getRadius() }],
				})),
			)
		}

		patchRadius('barGradient', isBarGradient, () => getConfig().barRadius)
		patchRadius('toast', isToast, () => getConfig().toastRadius)
		patchRadius('toastBorder', isToastBorder, () => getConfig().toastRadius)
	},
	SettingsComponent,
})
