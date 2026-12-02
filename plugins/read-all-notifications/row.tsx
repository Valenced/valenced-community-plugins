import { createContext, createElement, useContext } from 'react'
import { isComponent, isRecord } from './guards'
import type { AnyComponent, AnyProps } from './guards'

export type EntryKind = 'favorites' | 'dms'

const RowKindProp = '__readAllRowKind'

const RowKindContext = createContext<EntryKind | undefined>(undefined)
const wrappers = new WeakMap<object, AnyComponent>()

export function useRowKind(): EntryKind | undefined {
	return useContext(RowKindContext)
}

function getRowWrapper(Original: AnyComponent): AnyComponent {
	const existing = wrappers.get(Original)
	if (existing) return existing

	function ReadAllRow(props: AnyProps) {
		const { [RowKindProp]: kind, ...rest } = props

		return (
			<RowKindContext.Provider value={kind as EntryKind}>
				<Original {...rest} />
			</RowKindContext.Provider>
		)
	}

	wrappers.set(Original, ReadAllRow)
	return ReadAllRow
}

export function decorateRow(element: unknown, kind: EntryKind): unknown {
	if (!isRecord(element) || !isRecord(element.props)) return element
	if (!isComponent(element.type)) return element

	try {
		const props: AnyProps = { ...element.props, [RowKindProp]: kind }
		if (typeof element.key === 'string') props.key = element.key

		return createElement(getRowWrapper(element.type), props)
	} catch {
		return element
	}
}
