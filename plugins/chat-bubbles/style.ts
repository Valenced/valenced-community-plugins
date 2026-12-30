export const defaults = {
	radius: 18,
	avatar: 20,
	color: '#5865F2',
	opacity: 18,
}

export function validColor(value: string) {
	return /^#[0-9a-f]{6}$/i.test(value)
}
export function appearance(input: Partial<typeof defaults>) {
	const { color, radius, avatar, opacity } = { ...defaults, ...input }
	const clamp = (n: number, max: number, fallback: number) =>
		Number.isFinite(n) ? Math.round(Math.max(0, Math.min(n, max))) : fallback
	return {
		color: validColor(color) ? color : defaults.color,
		radius: clamp(radius, 40, defaults.radius),
		avatar: clamp(avatar, 24, defaults.avatar),
		opacity: clamp(opacity, 45, defaults.opacity),
	}
}
