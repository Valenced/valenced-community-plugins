interface Attachment {
	id?: string
	filename?: string
	size?: number
	content_type?: string
}
export interface Message {
	id: string
	channel_id: string
	guild_id?: string
	type?: number
	flags?: number
	content: string
	author?: { id?: string; username?: string; bot?: boolean }
	attachments?: Attachment[]
	embeds?: { type?: string; title?: string; description?: string }[]
	message_reference?: { message_id?: string }
}

const protectedText = /-----BEGIN [^-]*PRIVATE KEY-----/i

export function snapshot(message?: Message) {
	if (
		!message?.id ||
		!message.channel_id ||
		(message.flags ?? 0) & 64 ||
		typeof message.content !== 'string' ||
		protectedText.test(message.content) ||
		message.content.includes('||')
	)
		return
	const { author, attachments, embeds } = message
	if (attachments?.some(a => protectedText.test(a.filename ?? ''))) return
	const fields = {
		id: message.id,
		channel_id: message.channel_id,
		guild_id: message.guild_id,
		type: message.type,
		flags: message.flags,
		content: message.content,
		author: author && {
			id: author.id,
			username: author.username,
			bot: author.bot,
		},
		attachments: attachments?.map(({ id, filename, size, content_type }) => ({
			id,
			filename,
			size,
			content_type,
		})),
		embeds: embeds?.map(({ type, title, description }) => ({
			type: typeof type === 'string' ? type : undefined,
			title: typeof title === 'string' ? title : undefined,
			description: typeof description === 'string' ? description : undefined,
		})),
		referenced_message_id: message.message_reference?.message_id,
	}
	// Never serialize the full store record, including nested users, signed URLs or plugin state.
	const json = JSON.stringify(
		fields,
		(_key, value: unknown) =>
			typeof value === 'bigint' ? String(value) : value,
		2,
	)
	if (!protectedText.test(json)) return json
}
