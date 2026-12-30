interface Row {
	type?: number
	message?: { content?: unknown[]; embeds?: { type?: string; url?: string }[] }
}

export function revealLinks(row: Row, content?: string) {
	const message = row?.message
	if (
		row?.type !== 1 ||
		!Array.isArray(message?.content) ||
		message.content.length ||
		!Array.isArray(message.embeds) ||
		!content ||
		typeof content !== 'string'
	)
		return row
	const embedded = new Set(
		message.embeds
			.filter(e => e.type === 'image' || e.type === 'gifv')
			.map(e => e.url),
	)
	const urls = content.trim().split(/\s+/)
	if (
		!urls.every(url => /^https?:\/\/[^\s<>|]+$/i.test(url) && embedded.has(url))
	)
		return row
	const nodes: unknown[] = []
	for (const target of urls) {
		if (nodes.length) nodes.push({ type: 'text', content: '\n' })
		nodes.push({
			type: 'link',
			target,
			content: [{ type: 'text', content: target }],
		})
	}
	return { ...row, message: { ...message, content: nodes } }
}
