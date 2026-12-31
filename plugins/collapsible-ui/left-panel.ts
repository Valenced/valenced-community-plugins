import { cloneElement, isValidElement } from 'react'
import type { ReactElement, ReactNode } from 'react'
import type { ViewProps } from 'react-native'

type Panel = ReactElement<{ children?: ReactNode }>
type PanelChildren = [ReactNode, ReactElement<ViewProps>, ReactNode?]

export function getLeftPanelChildren(tree: Panel) {
	const child = tree.props.children
	const layer = isValidElement<{ children?: ReactNode }>(child)
		? child
		: undefined
	const children = layer ? layer.props.children : child
	if (
		!Array.isArray(children) ||
		children.length !== 2 ||
		!isValidElement<ViewProps>(children[1]) ||
		(layer && children[1].props.nativeID !== 'messages-parent-view')
	)
		return
	return { children: children as PanelChildren, layer }
}

export function replaceLeftPanelChildren(
	tree: Panel,
	layer: Panel | undefined,
	children: PanelChildren,
) {
	// Preserve the layer scope used by Discord's native channel and message screens.
	return cloneElement(tree, {
		children: layer ? cloneElement(layer, { children }) : children,
	})
}
