import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { onModuleFinishedImporting } from '@valenced/discord/utils/modules/metro/subscriptions'
import { initializeStickerDetailSheet, modules } from '../common'
import { createStickerActionRows } from '../components/actions/StickerActions'
import { patchStickerDetailFavoriteStar } from './favorites'
import {
	findReactNode,
	insertRowsIntoActionSheetGroup,
	patchFunction,
} from './reactTree'
import type { FC } from 'react'
import type { StickerNode } from '../types'

interface StickerDetailProps {
	renderableSticker?: { id: string; name?: string; format_type?: number }
}

interface StickerPickerProps {
	channel?: unknown
}

interface StickerOptionsProps {
	stickerUrl?: unknown
}

type AddCleanup = (cleanup: () => void) => void
type ReportError = (error: unknown) => void

let activeSticker: StickerNode | undefined

function nodeForSticker(
	renderable: StickerDetailProps['renderableSticker'],
): StickerNode | undefined {
	if (!renderable?.id) return
	const sticker = {
		...modules.stickerStore?.getStickerById(renderable.id),
		...renderable,
	}
	if (typeof sticker.format_type !== 'number') return
	return sticker as StickerNode
}

export function installStickerPatches(
	addCleanup: AddCleanup,
	reportError: ReportError,
) {
	addCleanup(() => {
		activeSticker = undefined
	})

	addCleanup(
		onModuleFinishedImporting((id, path) => {
			if (path !== 'modules/stickers/native/StickerPicker.tsx') return
			initializeStickerDetailSheet(id)
		}),
	)

	addCleanup(
		getModuleWithImportedPath<{
			default: FC<StickerDetailProps> | { type?: FC<StickerDetailProps> }
		}>('modules/stickers/native/StickerDetailActionSheet.tsx', module => {
			const component = module.default
			const patch = (parent: object, key: string) =>
				addCleanup(
					patchFunction(parent, key, (args, result) => {
						try {
							const renderable = (
								args[0] as {
									renderableSticker?: StickerDetailProps['renderableSticker']
								}
							)?.renderableSticker
							activeSticker = nodeForSticker(renderable)
						} catch (error) {
							reportError(`Failed to prepare sticker actions: ${String(error)}`)
						}
						patchStickerDetailFavoriteStar(result, reportError)
						return result
					}),
				)
			if (typeof component === 'function') patch(module, 'default')
			else if (typeof component?.type === 'function') patch(component, 'type')
		}),
	)

	addCleanup(
		getModuleWithImportedPath<{ default: FC<StickerOptionsProps> }>(
			'modules/stickers/native/StickerOptionsActionSheet.tsx',
			module => {
				addCleanup(
					patchFunction(module, 'default', (args, result) => {
						const stickerUrl = (args[0] as StickerOptionsProps | undefined)
							?.stickerUrl
						if (typeof stickerUrl !== 'string' || !activeSticker) return result

						const rows = createStickerActionRows(activeSticker)
						if (
							rows.length &&
							!insertRowsIntoActionSheetGroup(
								result,
								rows,
								<TableRowAssetIcon name="LinkIcon" />,
							)
						)
							throw new Error(
								'Sticker options sheet link row or TableRowGroup was not found.',
							)
						return result
					}),
				)
			},
		),
	)

	addCleanup(
		getModuleWithImportedPath<{
			default: FC<StickerPickerProps> | { type?: FC<StickerPickerProps> }
		}>('modules/stickers/native/StickerPicker.tsx', module => {
			const component = module.default
			const patch = (parent: object, key: string) =>
				addCleanup(
					patchFunction(parent, key, (args, result) => {
						const channel = (args[0] as StickerPickerProps | undefined)?.channel
						if (!channel || result == null) return result
						const grid = findReactNode(
							result,
							element =>
								!!element.props && 'onLongPressStickerDetail' in element.props,
						)
						if (grid?.props) {
							grid.props.onLongPressStickerDetail = (
								renderableSticker: unknown,
							) => {
								activeSticker = nodeForSticker(
									renderableSticker as StickerDetailProps['renderableSticker'],
								)
								modules.stickerDetailSheet!.showStickerDetailActionSheet({
									renderableSticker,
									channel,
								})
							}
						}
						return result
					}),
				)
			if (typeof component === 'function') patch(module, 'default')
			else if (typeof component?.type === 'function') patch(component, 'type')
		}),
	)
}
