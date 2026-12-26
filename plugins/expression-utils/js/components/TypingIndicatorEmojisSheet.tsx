import { ActionSheetActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { getStore, Stores } from '@valenced/discord/flux'
import { getModules } from '@valenced/modules/finders'
import { withDefaultExport, withProps } from '@valenced/modules/finders/filters'
import { useEffect, useState } from 'react'
import { Image } from 'react-native'
import {
	emojiSrc,
	openEmojiActionSheet,
	openUnicodeEmojiActionSheet,
} from '../utils/openEmojiActionSheet'

export type TypingIndicatorEmoji =
	| { id: string; name?: string; animated?: boolean }
	| { id?: null; name: string; animated?: boolean }

type ReportError = (error: unknown) => void

interface EmojiStore {
	getCustomEmojiById(
		id: string,
	): { name?: string; animated?: boolean } | undefined
	addChangeListener(listener: () => void): void
	removeChangeListener(listener: () => void): void
}

interface EmojiSourceData {
	guild?: { emojis?: TypingIndicatorEmoji[] }
	pack?: { previewEmojis?: TypingIndicatorEmoji[] }
}

interface EmojiSourceModule {
	getEmojiSourceData(id: string): Promise<EmojiSourceData | null>
}

interface UnicodeEmojisModule {
	default: {
		convertSurrogateToName(surrogate: string, includeColons: false): string
	}
}

let UnicodeEmojis: UnicodeEmojisModule['default'] | undefined

function resolveEmoji(emoji: TypingIndicatorEmoji) {
	if (!emoji.id || emoji.name) return emoji
	const stored = (
		Stores.EmojiStore as unknown as EmojiStore | undefined
	)?.getCustomEmojiById(emoji.id)
	return {
		...emoji,
		name: stored?.name,
		animated: emoji.animated ?? stored?.animated,
	}
}

function findSourceEmoji(source: EmojiSourceData | null, id: string) {
	return [
		...(source?.guild?.emojis ?? []),
		...(source?.pack?.previewEmojis ?? []),
	].find(emoji => emoji.id != null && String(emoji.id) === id)
}

function useResolvedEmojis(emojis: TypingIndicatorEmoji[]) {
	const [resolved, setResolved] = useState(() => emojis.map(resolveEmoji))

	useEffect(() => {
		let active = true
		let removeListener: (() => void) | undefined
		const cancel = getStore<EmojiStore>('EmojiStore', store => {
			const onChange = () => {
				if (!active) return
				setResolved(current =>
					current.map(emoji => {
						if (!emoji.id || emoji.name) return emoji
						const stored = store.getCustomEmojiById(emoji.id)
						return stored?.name ? { ...emoji, ...stored } : emoji
					}),
				)
			}
			store.addChangeListener(onChange)
			removeListener = () => store.removeChangeListener(onChange)
			onChange()
		})

		return () => {
			active = false
			cancel()
			removeListener?.()
		}
	}, [])

	useEffect(() => {
		let active = true
		const initial = emojis.map(resolveEmoji)
		setResolved(initial)
		const missing = initial.filter(
			(emoji): emoji is Extract<TypingIndicatorEmoji, { id: string }> =>
				!!emoji.id && !emoji.name,
		)
		if (missing.length === 0) return

		const cancel = getModules(
			withProps<EmojiSourceModule>('getEmojiSourceData'),
			module => {
				void Promise.all(
					initial.map(async emoji => {
						if (!emoji.id || emoji.name) return emoji
						try {
							const source = await module.getEmojiSourceData(emoji.id)
							const metadata = findSourceEmoji(source, emoji.id)
							return metadata ? { ...emoji, ...metadata } : emoji
						} catch {
							return emoji
						}
					}),
				).then(next => {
					if (active) setResolved(next)
				})
			},
			{ max: 1 },
		)

		return () => {
			active = false
			cancel()
		}
	}, [emojis])

	return resolved
}

function customEmojiName(emoji: TypingIndicatorEmoji) {
	return emoji.name?.trim() || undefined
}

function unicodeEmojiName(emoji: TypingIndicatorEmoji) {
	if (emoji.id || !emoji.name) return
	return UnicodeEmojis?.convertSurrogateToName(emoji.name, false) || undefined
}

function openEmojiActions(
	emoji: TypingIndicatorEmoji,
	reportError: ReportError,
) {
	const { id, animated } = emoji
	if (!id) return
	const name = customEmojiName(emoji)
	try {
		openEmojiActionSheet({ id, name, animated })
	} catch (error) {
		reportError(error)
	}
}

function openUnicodeEmojiActions(
	emoji: TypingIndicatorEmoji,
	reportError: ReportError,
) {
	if (!emoji.name) return
	const name = unicodeEmojiName(emoji)
	try {
		openUnicodeEmojiActionSheet(emoji.name, name)
	} catch (error) {
		reportError(error)
	}
}

function EmojiPreview({ emoji }: { emoji: TypingIndicatorEmoji }) {
	if (emoji.id) {
		return (
			<Image
				source={{ uri: emojiSrc(emoji.id, emoji.animated, 64) }}
				style={{ width: 24, height: 24 }}
			/>
		)
	}
	return (
		<Design.Text style={{ width: 24, fontSize: 22, lineHeight: 24 }}>
			{emoji.name}
		</Design.Text>
	)
}

function TypingIndicatorEmojis({
	emojis,
	reportError,
}: {
	emojis: TypingIndicatorEmoji[]
	reportError: ReportError
}) {
	const { ActionSheet, ActionSheetRow, BottomSheetTitleHeader } = Design
	const resolvedEmojis = useResolvedEmojis(emojis)
	const [, setUnicodeReady] = useState(Boolean(UnicodeEmojis))

	useEffect(
		() =>
			getModules(
				withDefaultExport(
					withProps<UnicodeEmojisModule['default']>('convertSurrogateToName'),
				),
				module => {
					UnicodeEmojis = module.default
					setUnicodeReady(true)
				},
				{ max: 1 },
			),
		[],
	)

	return (
		<ActionSheet header={<BottomSheetTitleHeader title="Typing emoji" />}>
			<ActionSheetRow.Group>
				{resolvedEmojis.map((emoji, index) => {
					const name = customEmojiName(emoji) ?? unicodeEmojiName(emoji)
					return (
						<ActionSheetRow
							key={emoji.id ?? emoji.name ?? index}
							label={name ? `:${name}:` : `Emoji ${emoji.id ?? index + 1}`}
							icon={<EmojiPreview emoji={emoji} />}
							disabled={!emoji.id && !emoji.name}
							onPress={() =>
								emoji.id
									? openEmojiActions(emoji, reportError)
									: openUnicodeEmojiActions(emoji, reportError)
							}
						/>
					)
				})}
			</ActionSheetRow.Group>
		</ActionSheet>
	)
}

export function openTypingIndicatorEmojis(
	emojis: TypingIndicatorEmoji[],
	reportError: ReportError,
) {
	ActionSheetActionCreators.openLazy(
		Promise.resolve({
			default: () => (
				<TypingIndicatorEmojis emojis={emojis} reportError={reportError} />
			),
		}),
		'expression-utils-typing-emojis',
		{},
		'stack',
	)
}
