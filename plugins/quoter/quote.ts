export interface Message {
	id: string
	channel_id: string
	content: string
	flags?: number
	author?: { id: string; username?: string; globalName?: string }
	attachments?: { filename?: string }[]
}
export interface Card {
	text: string
	author: string
}

const sensitive =
	/-----BEGIN [^-]*PRIVATE KEY-----|\b[a-f\d]{64}\b|\bAIza[\w-]{35}|\b[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\b/i

export function cardFor(message?: Message): Card | undefined {
	if (
		!message?.id ||
		!message.channel_id ||
		!message.author?.id ||
		(message.flags ?? 0) & 64 ||
		typeof message.content !== 'string'
	)
		return
	// Don't export raw IDs or guess the meaning of markup the renderer cannot reproduce.
	const raw = message.content.trim()
	if (
		raw.length > 900 ||
		sensitive.test(raw) ||
		/<(?:@[!&]?|#|t:|\/)[^>]+>|`|~~|\]\(/.test(raw)
	)
		return
	const text = raw
		.replace(/<a?:(\w{2,32}):\d{15,20}>/g, ':$1:')
		.replace(/(\*\*|__)([^\n]+?)\1/g, '$2')
		.replace(/(^|\s)([*_])([^*_\n]+?)\2(?=\s|$|[.,!?])/g, '$1$3')
		.trim()
	const author =
		message.author.globalName?.trim() || message.author.username?.trim()
	if (
		!author ||
		author.length > 80 ||
		!text ||
		text.includes('||') ||
		sensitive.test(text) ||
		sensitive.test(author) ||
		message.attachments?.some(file => sensitive.test(file.filename ?? ''))
	)
		return
	return { text, author }
}

export function unchanged(original: Message, stored?: Message) {
	if (
		!stored ||
		original.id !== stored.id ||
		original.channel_id !== stored.channel_id ||
		original.author?.id !== stored.author?.id ||
		original.content !== stored.content
	)
		return false
	const current = cardFor(stored)
	return !!current && current.author === cardFor(original)?.author
}
