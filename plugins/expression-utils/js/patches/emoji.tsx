import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { createEmojiActionRows } from '../components/actions/EmojiActions'
import { patchEmojiFavoriteStar } from './favorites'
import { insertRowsIntoActionSheetGroup, patchFunction } from './reactTree'
import type { FC } from 'react'
import type { EmojiNode } from '../types'

interface EmojiContentProps {
	emojiNode?: { id: string; src: string; alt: string; animated?: boolean }
}

interface EmojiOptionsProps {
	emojiSrc: string
}

type AddCleanup = (cleanup: () => void) => void
type ReportError = (error: unknown) => void

let activeEmoji: EmojiNode | undefined

export function installEmojiSheetPatch(
	addCleanup: AddCleanup,
	reportError: ReportError,
) {
	addCleanup(() => {
		activeEmoji = undefined
	})

	addCleanup(
		getModuleWithImportedPath<{
			default: FC<EmojiContentProps>
		}>('modules/messages/native/emoji/CustomEmojiContent.tsx', module => {
			addCleanup(
				patchFunction(module, 'default', (args, result) => {
					const emoji = (args[0] as EmojiContentProps | undefined)?.emojiNode
					activeEmoji = emoji?.id
						? {
								id: emoji.id,
								src: emoji.src,
								alt: emoji.alt,
								animated: emoji.animated,
							}
						: undefined
					patchEmojiFavoriteStar(result, args[0], reportError)
					return result
				}),
			)
		}),
	)

	addCleanup(
		getModuleWithImportedPath<{
			default: FC<EmojiOptionsProps>
		}>('modules/messages/native/emoji/EmojiOptionsActionSheet.tsx', module => {
			addCleanup(
				patchFunction(module, 'default', (_args, result) => {
					try {
						if (activeEmoji) {
							const rows = createEmojiActionRows(activeEmoji)
							if (
								!insertRowsIntoActionSheetGroup(
									result,
									rows,
									<TableRowAssetIcon name="LinkIcon" />,
								)
							) {
								throw new Error(
									'Emoji options sheet link row or TableRowGroup was not found.',
								)
							}
						}
					} catch (error) {
						reportError(`Failed to add emoji actions to menu: ${String(error)}`)
					}
					return result
				}),
			)
		}),
	)
}
