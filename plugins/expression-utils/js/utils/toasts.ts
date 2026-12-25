import { Tokens } from '@valenced/discord/common/tokens'
import { createElement } from 'react'
import { ActivityIndicator } from 'react-native'
import type { ReactNode } from 'react'

export type ToastVariant = 'default' | 'success' | 'critical'
export const UPLOAD_TOAST_KEY = 'expression-utils-upload-status'

export interface ToastOptions {
	duration?: number
	subtitle?: string
	icon?: () => ReactNode
}

interface ToastInput {
	content: string
	key?: string
	variant?: ToastVariant
	duration?: number
	subtitle?: ReactNode
	icon?: () => ReactNode
}

interface ToastApi {
	show(input: ToastInput | string): string
	update(id: string, patch: Partial<ToastInput>): boolean
	list(): Array<{ id: string; key: string }>
}

declare module '@valenced/plugins/types' {
	interface PluginApi {
		toasts: ToastApi
	}
}

let toastApi: ToastApi | undefined
const toastIds = new Map<string, string>()

export const uploadSpinner = () =>
	createElement(ActivityIndicator, {
		size: 'small',
		color: Tokens.default.colors.MOBILE_TEXT_HEADING_PRIMARY,
	})

export function configureToastApi(api: ToastApi | undefined): void {
	toastApi = api
	toastIds.clear()
}

function requireToastApi(): ToastApi {
	if (!toastApi) throw new Error('Toast API is not initialized')
	return toastApi
}

export function showToast(
	key: string,
	text: string,
	variant: ToastVariant = 'default',
	options: ToastOptions = {},
) {
	const api = requireToastApi()
	const input: ToastInput = {
		key,
		content: text,
		variant,
		icon: options.icon,
		subtitle: options.subtitle,
		...(options.duration === undefined ? {} : { duration: options.duration }),
	}
	const existingId =
		toastIds.get(key) ?? api.list().find(toast => toast.key === key)?.id
	if (existingId && api.update(existingId, input)) {
		toastIds.set(key, existingId)
		return existingId
	}

	const id = api.show(input)
	toastIds.set(key, id)
	return id
}
