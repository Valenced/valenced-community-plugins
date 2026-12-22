export type Picture = string | number

export function largeImage(input: unknown) {
	if (typeof input === 'number')
		return Number.isSafeInteger(input) && input > 0 ? input : undefined
	if (typeof input !== 'string' || /[\s\\]/.test(input)) return
	if (
		!/^https:\/\/(?:cdn\.discordapp\.com|media\.discordapp\.net)\/(?:avatars|banners|guilds|icons|embed\/avatars)\//i.test(
			input,
		)
	)
		return
	const [path, query] = input.split('#')[0].split('?')
	const params = (query ?? '')
		.split('&')
		.filter(pair => pair && !/^(?:width|height|size)=/i.test(pair))
	params.push('size=2048')
	return `${path}?${params.join('&')}`
}
