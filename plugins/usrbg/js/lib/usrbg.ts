export interface UsrbgData {
	endpoint: string
	bucket: string
	prefix: string
	/** Discord user ID -> cache-busting tag. */
	users: Record<string, string>
}

export interface UsrbgCache extends UsrbgData {
	fetchedAt: number
}

export function isUsrbgData(value: unknown): value is UsrbgData {
	const data = value as Partial<UsrbgData> | null

	return (
		typeof data?.endpoint === 'string' &&
		/^https?:\/\//i.test(data.endpoint) &&
		typeof data.bucket === 'string' &&
		data.bucket.length > 0 &&
		typeof data.prefix === 'string' &&
		typeof data.users === 'object' &&
		data.users !== null &&
		!Array.isArray(data.users)
	)
}

/**
 * Builds the USRBG banner URL for a user.
 *
 * The list stores an etag per user, so the URL changes whenever the banner
 * image is replaced. That lets Discord's image cache behave normally.
 */
export function usrbgBanner(
	data: UsrbgData | undefined,
	userId: string | undefined,
): string | undefined {
	if (!data || !userId) return

	const tag = data.users[userId]
	if (typeof tag !== 'string' || tag.length === 0) return

	const endpoint = data.endpoint.replace(/\/+$/, '')
	const bucket = data.bucket.replace(/^\/+|\/+$/g, '')
	const prefix = data.prefix.replace(/^\/+/, '')

	return `${endpoint}/${bucket}/${prefix}${userId}?${tag}`
}
