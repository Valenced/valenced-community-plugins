/**
 * Pure helpers that recognise Discord's "Delete Message" confirmation and pull out
 * the handler of its confirm button. Nothing here touches Discord, so it is unit-tested.
 */

/** English fallbacks, used when Discord's translations can't be read. */
export const FallbackDeleteTitles = ['Delete Message']
export const FallbackConfirmTexts = ['Delete']

const MAX_DEPTH = 24

type Handler = (...args: unknown[]) => unknown

interface ElementLike {
	props?: Record<string, unknown> | null
}

function isElementLike(node: unknown): node is ElementLike {
	return (
		typeof node === 'object' &&
		node !== null &&
		'props' in node &&
		typeof (node as ElementLike).props === 'object'
	)
}

export function normalize(text: string): string {
	return text.replace(/\s+/g, ' ').trim().toLowerCase()
}

/** Flattens strings, numbers, arrays and element children into plain text. */
export function textOf(node: unknown, depth = 0): string {
	if (depth > MAX_DEPTH || node == null || typeof node === 'boolean') return ''
	if (typeof node === 'string' || typeof node === 'number') return String(node)
	if (Array.isArray(node))
		return node.map(child => textOf(child, depth + 1)).join('')
	if (isElementLike(node)) return textOf(node.props?.children, depth + 1)
	return ''
}

/** Whether `title` reads exactly like one of `titles` (case and spacing ignored). */
export function isDeleteTitle(
	title: unknown,
	titles: Iterable<string>,
): boolean {
	const text = normalize(textOf(title))
	if (!text) return false
	for (const candidate of titles) if (normalize(candidate) === text) return true
	return false
}

interface Candidate {
	onPress: Handler
	variant?: unknown
	text: string
	/** Came from an explicit `onConfirm` callback rather than a button press. */
	confirm?: boolean
}

function collectPressables(node: unknown, out: Candidate[], depth = 0) {
	if (depth > MAX_DEPTH || node == null || typeof node !== 'object') return
	if (Array.isArray(node)) {
		for (const child of node) collectPressables(child, out, depth + 1)
		return
	}
	if (!isElementLike(node) || !node.props) return

	const { onPress, onConfirm, variant, text, confirmText, children } =
		node.props
	const label = normalize(typeof text === 'string' ? text : textOf(children))
	if (typeof onPress === 'function')
		out.push({ onPress: onPress as Handler, variant, text: label })
	if (typeof onConfirm === 'function')
		out.push({
			onPress: onConfirm as Handler,
			variant,
			text: typeof confirmText === 'string' ? normalize(confirmText) : label,
			confirm: true,
		})

	collectPressables(children, out, depth + 1)
}

/**
 * Finds the confirm handler among an alert's action buttons: the destructive button,
 * or else the one labelled like `confirmTexts`. Returns `undefined` when unsure.
 */
export function findConfirmAction(
	actions: unknown,
	confirmTexts: Iterable<string>,
): Handler | undefined {
	const candidates: Candidate[] = []
	collectPressables(actions, candidates)

	const confirms = candidates.filter(c => c.confirm)
	if (confirms.length === 1) return confirms[0]!.onPress

	const destructive = candidates.filter(c => c.variant === 'destructive')
	if (destructive.length === 1) return destructive[0]!.onPress

	const texts = new Set([...confirmTexts].map(normalize))
	const labelled = candidates.filter(c => texts.has(c.text))
	if (labelled.length === 1) return labelled[0]!.onPress

	return undefined
}

/**
 * Finds the confirm callback of a legacy alert, which takes callbacks such as
 * `onConfirm` instead of action buttons. Secondary confirms are never picked.
 */
export function findLegacyConfirm(
	props: Record<string, unknown> | null | undefined,
): Handler | undefined {
	if (!props) return undefined
	if (typeof props.onConfirm === 'function') return props.onConfirm as Handler

	const confirms = Object.keys(props).filter(
		key =>
			/^onConfirm/.test(key) &&
			!/secondary/i.test(key) &&
			typeof props[key] === 'function',
	)
	return confirms.length === 1 ? (props[confirms[0]!] as Handler) : undefined
}

/** Prop names (never values) of an alert, for diagnosing a missed confirmation. */
export function describeProps(
	props: Record<string, unknown> | null | undefined,
) {
	if (!props) return '(none)'
	return Object.keys(props)
		.sort()
		.map(key => `${key}:${typeof props[key]}`)
		.join(', ')
}

const LABEL_PROPS = new Set(['text', 'variant', 'confirmText', 'cancelText'])

function typeName(type: unknown): string {
	if (typeof type === 'string') return type
	if (typeof type === 'function')
		return (
			(type as { displayName?: string }).displayName || type.name || 'Anonymous'
		)
	if (type && typeof type === 'object') {
		const inner = type as {
			displayName?: string
			type?: unknown
			render?: unknown
		}
		if (inner.displayName) return inner.displayName
		if (inner.type) return `Memo(${typeName(inner.type)})`
		if (inner.render) return `ForwardRef(${typeName(inner.render)})`
	}
	if (typeof type === 'symbol') return type.description ?? 'Symbol'
	return typeof type
}

/**
 * Summarises the shape of an element tree for diagnostics: component names, prop
 * names and types, and button labels only. Never includes other values.
 */
export function describeTree(node: unknown, depth = 0): string {
	if (depth > 5) return '…'
	if (node == null || typeof node === 'boolean') return String(node)
	if (typeof node === 'string') return 'string'
	if (typeof node !== 'object') return typeof node
	if (Array.isArray(node))
		return `[${node.map(child => describeTree(child, depth + 1)).join(', ')}]`
	if (!isElementLike(node)) return 'object'

	const props = node.props ?? {}
	const parts = Object.keys(props)
		.filter(key => key !== 'children')
		.sort()
		.map(key => {
			const value = props[key]
			return LABEL_PROPS.has(key) && typeof value === 'string'
				? `${key}=${JSON.stringify(value.slice(0, 24))}`
				: `${key}:${typeof value}`
		})
	if ('children' in props)
		parts.push(`children=${describeTree(props.children, depth + 1)}`)

	return `${typeName((node as { type?: unknown }).type)}{${parts.join(' ')}}`
}

/** A button as passed to React Native's `Alert.alert`. */
export interface NativeAlertButton {
	text?: string
	style?: 'default' | 'cancel' | 'destructive'
	onPress?: Handler
}

/** Same as {@link findConfirmAction}, for React Native `Alert.alert` buttons. */
export function findNativeConfirmButton(
	buttons: unknown,
	confirmTexts: Iterable<string>,
): Handler | undefined {
	if (!Array.isArray(buttons)) return undefined
	const pressable = (buttons as NativeAlertButton[]).filter(
		b => b && typeof b.onPress === 'function',
	)

	const destructive = pressable.filter(b => b.style === 'destructive')
	if (destructive.length === 1) return destructive[0]!.onPress

	const texts = new Set([...confirmTexts].map(normalize))
	const labelled = pressable.filter(b => texts.has(normalize(b.text ?? '')))
	if (labelled.length === 1) return labelled[0]!.onPress

	return undefined
}
