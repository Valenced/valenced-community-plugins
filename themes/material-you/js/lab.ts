// sRGB <-> CIELAB (D65), where L* is Material's tone

export type Lab = [l: number, a: number, b: number]

const Epsilon = 216 / 24389
const Kappa = 24389 / 27
const Xn = 0.95047
const Zn = 1.08883

const toLinear = (c: number) =>
	c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
const toGamma = (c: number) =>
	c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055

const f = (t: number) => (t > Epsilon ? Math.cbrt(t) : (Kappa * t + 16) / 116)
const fInverse = (t: number) =>
	t ** 3 > Epsilon ? t ** 3 : (116 * t - 16) / Kappa

const toByte = (c: number) =>
	Math.round(Math.min(1, Math.max(0, toGamma(c))) * 255)
		.toString(16)
		.padStart(2, '0')

/** Ignores alpha */
export function hexToLab(hex: string): Lab {
	const n = Number.parseInt(hex.slice(1, 7), 16)
	const r = toLinear(((n >> 16) & 255) / 255)
	const g = toLinear(((n >> 8) & 255) / 255)
	const b = toLinear((n & 255) / 255)

	const fx = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / Xn)
	const fy = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b)
	const fz = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / Zn)

	return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

/** Clamps out-of-gamut channels */
export function labToHex([l, a, b]: Lab) {
	const fy = (l + 16) / 116
	const x = fInverse(fy + a / 500) * Xn
	const y = l > Kappa * Epsilon ? fy ** 3 : l / Kappa
	const z = fInverse(fy - b / 200) * Zn

	return `#${toByte(3.2404542 * x - 1.5371385 * y - 0.4985314 * z)}${toByte(
		-0.969266 * x + 1.8760108 * y + 0.041556 * z,
	)}${toByte(0.0556434 * x - 0.2040259 * y + 1.0572252 * z)}`
}
