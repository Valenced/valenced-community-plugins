import { AlertActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import { insteadJSX } from '@valenced/react/jsx-runtime'
import { unproxify } from '@valenced/utils/proxy'
import { Alert } from 'react-native'
import {
	describeProps,
	describeTree,
	FallbackConfirmTexts,
	FallbackDeleteTitles,
	findConfirmAction,
	findLegacyConfirm,
	findNativeConfirmButton,
	isDeleteTitle,
	normalize,
	textOf,
} from './lib/match'
import type { ReactElement } from 'react'

interface Intl {
	intl: { string(message: unknown): string }
	t: Record<string, unknown>
	getAvailableLocales(): unknown
}

interface AlertProps {
	title?: unknown
	actions?: unknown
}

type LegacyAlerts = {
	show(options: Record<string, unknown>, ...rest: unknown[]): unknown
	openLazy: unknown
	close: unknown
}

type AlertCreators = {
	openAlert(key: string, alert: ReactElement, ...rest: unknown[]): unknown
	dismissAlert(key: string): unknown
}

// Discord's "Delete Message" strings (the same keys Message Logger reads)
const DeleteMessageKeys = ['xwMqD7', 'MWMcg7']

/** Ignore a second render of an alert that was already confirmed within this window. */
const RECONFIRM_GUARD_MS = 1500

export default plugin({
	start({ cleanup, logger }) {
		let intl: Intl | undefined

		cleanup(
			getModules(
				// intl/index.native.tsx
				withProps<Intl>('intl', 't', 'getAvailableLocales'),
				exports => {
					intl = exports
				},
			),
		)

		const deleteTitles = () => {
			const titles = new Set(FallbackDeleteTitles)
			if (intl)
				for (const key of DeleteMessageKeys)
					try {
						const text = intl.intl.string(intl.t[key])
						if (typeof text === 'string' && text) titles.add(text)
					} catch {
						// Missing key in this Discord version, keep the others
					}
			return titles
		}

		const describe = (title: unknown) =>
			JSON.stringify(normalize(textOf(title)).slice(0, 80))

		/** Returns the confirm handler when `props` belong to a delete confirmation. */
		const confirmOf = (props: AlertProps | null | undefined) => {
			if (!props || !('title' in props)) return undefined
			if (!isDeleteTitle(props.title, deleteTitles())) return undefined

			const confirm =
				findConfirmAction(props.actions, FallbackConfirmTexts) ??
				findLegacyConfirm(props as Record<string, unknown>)
			if (!confirm)
				logger.warn(
					`Quick Delete: found the ${describe(props.title)} alert but not its confirm button, leaving it alone. Props: ${describeProps(props as Record<string, unknown>)}. Actions: ${describeTree(props.actions).slice(0, 600)}`,
				)
			return confirm
		}

		const run = (confirm: (...args: unknown[]) => unknown, how: string) => {
			try {
				confirm()
				logger.log(`Quick Delete: deleted without confirmation (${how}).`)
			} catch (e) {
				logger.error('Quick Delete: the confirm handler threw', e)
			}
		}

		// Discord's legacy alert module: show({ title, body, confirmText, onConfirm, ... }).
		// It builds the AlertModal and opens it as "legacy-alert-<n>", so catching the
		// call here skips the popup before it exists.
		cleanup(
			getModules(
				withProps<LegacyAlerts>('show', 'openLazy', 'close'),
				exports => {
					const legacy = exports as unknown as LegacyAlerts
					if (typeof legacy?.show !== 'function') return
					cleanup(
						instead(legacy, 'show', function (this: unknown, args, original) {
							const [options] = args as [Record<string, unknown> | undefined]
							try {
								if (options && isDeleteTitle(options.title, deleteTitles())) {
									const confirm =
										findLegacyConfirm(options) ??
										findConfirmAction(options.actions, FallbackConfirmTexts)
									if (confirm) {
										run(confirm, 'legacy alert')
										return undefined
									}
									logger.warn(
										`Quick Delete: found the legacy delete alert but not its confirm callback, leaving it alone. Options: ${describeProps(options)}`,
									)
								}
							} catch (e) {
								logger.error(
									'Quick Delete: failed to inspect a legacy alert',
									e,
								)
							}
							return Reflect.apply(original, this, args)
						}),
					)
					logger.log('Quick Delete: hooked the legacy alert module.')
				},
			),
		)

		// Alerts opened through Discord's alert system
		const creators = unproxify(AlertActionCreators) as unknown as AlertCreators
		let openCount = 0
		let lastKey: string | undefined

		if (creators && typeof creators.openAlert === 'function')
			cleanup(
				instead(
					creators,
					'openAlert',
					function (this: unknown, args, original) {
						const [key, element] = args as [string, ReactElement<AlertProps>]
						try {
							const confirm = confirmOf(element?.props)
							if (confirm) {
								run(confirm, 'alert')
								return undefined
							}
							logger.log(
								`Quick Delete: alert ${JSON.stringify(key)} is not a delete confirmation, showing it.`,
							)
						} catch (e) {
							logger.error('Quick Delete: failed to inspect an alert', e)
						}

						openCount++
						lastKey = key
						return Reflect.apply(original, this, args)
					},
				),
			)
		else
			logger.warn('Quick Delete: AlertActionCreators.openAlert was not found.')

		// The alert component itself, for confirmations wrapped in another component
		const design = unproxify(Design) as unknown as
			| Record<string, unknown>
			| undefined
		const rawModal = design?.AlertModal
		const AlertModal =
			rawModal && typeof rawModal === 'object'
				? unproxify(rawModal as object)
				: rawModal
		let handledOpen = -1
		let handledAt = 0

		if (AlertModal)
			cleanup(
				insteadJSX(AlertModal as never, (args, jsx) => {
					const [, props] = args as unknown as [unknown, AlertProps]
					let confirm: ((...a: unknown[]) => unknown) | undefined
					try {
						confirm = confirmOf(props)
					} catch (e) {
						logger.error('Quick Delete: failed to inspect an alert', e)
					}
					if (!confirm) {
						const [type, original, key] = args
						return jsx(type as never, original as never, key)
					}

					// Re-renders create new elements, confirm each opened alert only once
					const now = Date.now()
					const fresh =
						openCount > 0
							? handledOpen !== openCount
							: now - handledAt > RECONFIRM_GUARD_MS
					if (fresh) {
						handledOpen = openCount
						handledAt = now
						const key = lastKey
						setTimeout(() => {
							run(confirm!, 'modal')
							if (key) creators?.dismissAlert?.(key)
						}, 0)
					}
					return null
				}),
			)
		else logger.warn('Quick Delete: Design.AlertModal was not found.')

		// React Native's built-in alert, used by some Discord versions
		const NativeAlert = Alert as unknown as {
			alert(
				title: unknown,
				message?: unknown,
				buttons?: unknown,
				...rest: unknown[]
			): unknown
		}
		if (NativeAlert && typeof NativeAlert.alert === 'function')
			cleanup(
				instead(NativeAlert, 'alert', function (this: unknown, args, original) {
					const [title, , buttons] = args as [unknown, unknown, unknown]
					try {
						if (isDeleteTitle(title, deleteTitles())) {
							const confirm = findNativeConfirmButton(
								buttons,
								FallbackConfirmTexts,
							)
							if (confirm) {
								run(confirm, 'native alert')
								return undefined
							}
							logger.warn(
								'Quick Delete: found the native delete alert but not its confirm button, leaving it alone.',
							)
						}
					} catch (e) {
						logger.error('Quick Delete: failed to inspect a native alert', e)
					}
					return Reflect.apply(original, this, args)
				}),
			)

		logger.log('Quick Delete: watching for "Delete Message" confirmations.')
	},
})
