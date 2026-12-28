import { instead } from '@valenced/patcher'
import { findInReactFiber } from '@valenced/utils/react'
import { withDeveloperMode } from './developerMode'
import type { ReactElement } from 'react'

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
			// All patchFunction targets are expression sheets/components, so they
			// may render as if Developer Mode were enabled.
			return mutate(
				args,
				withDeveloperMode(() => Reflect.apply(original, this, args)),
			)
		},
	)
}

export function findReactNode(
	root: unknown,
	predicate: (value: ElementLike) => boolean,
): ElementLike | undefined {
	if (!root || typeof root !== 'object') return
	return findInReactFiber(root as ReactElement, node =>
		predicate(node as ElementLike),
	) as ElementLike | undefined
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
