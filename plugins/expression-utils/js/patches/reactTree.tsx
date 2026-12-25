import { instead } from '@valenced/patcher'

export interface ElementLike {
	type?: unknown
	props?: {
		children?: unknown
		[key: string]: unknown
	}
}

export function patchFunction(
	parent: object,
	key: string,
	mutate: (args: unknown[], result: unknown) => unknown,
) {
	return instead(
		parent as Record<string, (...args: any[]) => any>,
		key,
		function (args, original) {
			return mutate(args, Reflect.apply(original, this, args))
		},
	)
}

export function findReactNode(
	root: unknown,
	predicate: (value: ElementLike) => boolean,
	visited = new Set<object>(),
): ElementLike | undefined {
	if (!root || typeof root !== 'object' || visited.has(root)) return
	visited.add(root)

	if (Array.isArray(root)) {
		for (const item of root) {
			const match = findReactNode(item, predicate, visited)
			if (match) return match
		}
		return
	}

	const element = root as ElementLike
	if (predicate(element)) return element
	return findReactNode(element.props?.children, predicate, visited)
}

export function insertRowsIntoActionSheetGroup(
	root: unknown,
	actionRows: unknown[],
	nativeRowIcon: unknown,
) {
	if (!actionRows.length) return false
	const group = findReactNode(root, element => element.props?.hasIcons === true)
	if (!group?.props) return false

	const existing = group.props.children
	const rows =
		existing == null ? [] : Array.isArray(existing) ? existing : [existing]
	const nativeRow = findReactNode(
		rows,
		element => typeof element.props?.onPress === 'function',
	)
	if (!nativeRow?.props) return false

	nativeRow.props.icon = nativeRowIcon
	group.props.children = [actionRows[0], ...rows, ...actionRows.slice(1)]
	return true
}
