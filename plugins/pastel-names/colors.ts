const dark = [
	'#FFACB9',
	'#FFC58A',
	'#F2DA78',
	'#92DFC2',
	'#78DAEC',
	'#90BEFF',
	'#BEAFFF',
	'#E6ACF2',
]
const light = [
	'#A4274E',
	'#934412',
	'#775800',
	'#106B50',
	'#06697B',
	'#2659A6',
	'#6246A5',
	'#853C95',
]

export function nameColor(id: string, lightTheme: boolean) {
	let hash = 0
	for (let i = 0; i < id.length; i++)
		hash = (Math.imul(31, hash) + id.charCodeAt(i)) | 0
	const colors = lightTheme ? light : dark
	return colors[(hash ^ (hash >>> 16)) & (colors.length - 1)]
}

interface Node {
	type?: string
	userId?: string
	roleColor?: number | null
	colorString?: string | null
	content?: unknown
	items?: Node[][]
}
interface Author {
	authorId?: string
	roleColor?: number | null
	roleColors?: unknown
	// Discord 358.15 fills both with the default text color for uncolored authors.
	colorString?: number | string | null
	usernameColor?: number | null
	content?: Node[]
	referencedMessage?: { message?: Author }
}

export interface Row {
	type?: number
	message?: Author
}
export function colorRow(
	row: Row,
	lightTheme: boolean,
	resolve: (hex: string) => number | null,
) {
	if (row?.type !== 1 || !row.message) return row
	const tint = (id: string) => {
		const colorString = nameColor(id, lightTheme)
		const roleColor = resolve(colorString)
		return roleColor == null ? undefined : { roleColor, colorString }
	}
	function mentions(nodes: Node[], depth = 0): Node[] {
		if (depth > 12) return nodes
		let changed = false
		const next = nodes.map(node => {
			if (
				node?.type === 'mention' &&
				node.userId &&
				!node.roleColor &&
				!node.colorString
			) {
				const color = tint(node.userId)
				if (color) {
					changed = true
					return { ...node, ...color, color: color.roleColor }
				}
			}
			let result = node
			if (Array.isArray(node?.content)) {
				const content = mentions(node.content, depth + 1)
				if (content !== node.content) result = { ...node, content }
			}
			const items = node?.items
			if (Array.isArray(items)) {
				const nextItems = items.map(item =>
					Array.isArray(item) ? mentions(item, depth + 1) : item,
				)
				if (nextItems.some((item, index) => item !== items[index]))
					result = { ...result, items: nextItems }
			}
			if (result !== node) changed = true
			return result
		})
		return changed ? next : nodes
	}
	function author(input: Author) {
		const color =
			input.authorId && !input.roleColor && !input.roleColors
				? tint(input.authorId)?.roleColor
				: undefined
		const content = Array.isArray(input.content)
			? mentions(input.content)
			: input.content
		if (color == null && content === input.content) return input
		return color == null
			? { ...input, content }
			: {
					...input,
					content,
					roleColor: color,
					colorString: color,
					usernameColor: color,
				}
	}
	let message = author(row.message)
	const ref = message.referencedMessage
	if (ref?.message) {
		const reply = author(ref.message)
		if (reply !== ref.message)
			message = { ...message, referencedMessage: { ...ref, message: reply } }
	}
	return message === row.message ? row : { ...row, message }
}
