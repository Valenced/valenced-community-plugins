export interface Selection {
	path: string
	mime: string
	size: number
	filename?: string
	handle?: string
}

const extensions: Record<string, string> = {
	'image/png': 'png',
	'image/jpeg': 'jpg',
	'image/webp': 'webp',
	'image/gif': 'gif',
	'image/heic': 'heic',
	'video/mp4': 'mp4',
	'video/quicktime': 'mov',
	'video/webm': 'webm',
}

const endpoint = 'https://catbox.moe/user/api.php'
const sensitive =
	/(?:^|[\\/])\.env(?:\.|$)|\.(?:pem|key|p12|pfx|kdbx|keystore|jks|gpg|asc|ovpn|mobileprovision)(?:$|[?#])/i

export function mediaFile(picked: Selection) {
	const { path, mime, size, filename, handle } = picked
	if (
		typeof path !== 'string' ||
		!Number.isSafeInteger(size) ||
		size <= 0 ||
		size > 200_000_000 ||
		!/^(?:\/[^/]|file:\/\/\/|content:\/\/)/.test(path) ||
		/[\r\n]/.test(path)
	)
		return
	let decoded: string
	try {
		decoded = decodeURIComponent(path)
	} catch {
		return
	}
	if (sensitive.test(decoded) || (filename && sensitive.test(filename))) return
	const uri = path.startsWith('/') ? `file://${path}` : path
	if (handle) {
		if (
			!filename ||
			/[\\/\p{Cc}]/u.test(filename) ||
			!uri.startsWith('file:///')
		)
			return
		const ext =
			filename.match(/\.([a-z0-9]{1,16})$/i)?.[1]?.toLowerCase() ?? 'bin'
		return { uri, type: 'application/octet-stream', name: `file.${ext}` }
	}
	if (
		!Object.keys(extensions).includes(mime) ||
		/\.(?:txt|json)$/i.test(filename ?? decoded)
	)
		return
	return { uri, type: mime, name: `media.${extensions[mime]}` }
}

export async function upload(
	picked: Selection,
	confirm: () => Promise<boolean>,
	signal: AbortSignal,
	progress: (percent: number) => void = () => {},
) {
	const file = mediaFile(picked)
	if (!file) throw new Error('Unsupported file')
	if (signal.aborted || !(await confirm()) || signal.aborted) return
	const form = new FormData()
	form.append('reqtype', 'fileupload')
	// React Native accepts URI parts without copying the file through JavaScript.
	const multipart = form as FormData & {
		append(key: string, value: typeof file): void
	}
	multipart.append('fileToUpload', file)
	const request = new XMLHttpRequest()
	const abort = () => request.abort()
	try {
		return await new Promise<string>((resolve, reject) => {
			const failed = () => reject(new Error('Upload failed'))
			request.open('POST', endpoint)
			request.timeout = Math.max(300000, Math.ceil(picked.size / 128) + 60000)
			request.withCredentials = false
			request.upload.onprogress = event => {
				if (event.lengthComputable && event.total > 0)
					progress(
						Math.min(100, Math.round((event.loaded * 100) / event.total)),
					)
			}
			request.onerror = request.onabort = request.ontimeout = failed
			request.onload = () => {
				const link = request.responseText.trim()
				if (
					request.status !== 200 ||
					(request.responseURL && request.responseURL !== endpoint) ||
					!/^https:\/\/files\.catbox\.moe\/[a-z\d_-]+\.[a-z\d]+$/i.test(link)
				)
					return failed()
				resolve(link)
			}
			signal.addEventListener('abort', abort)
			request.send(form)
		})
	} finally {
		signal.removeEventListener('abort', abort)
	}
}
