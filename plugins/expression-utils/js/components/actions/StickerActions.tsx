import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { ActionSheetActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { Platform } from 'react-native'
import { StickerFormat } from '../../types'
import { copyStickerAsImage, downloadSticker } from '../../utils/imageActions'
import { openExpressionStealer } from '../ExpressionStealerActionSheet'
import type { ReactElement } from 'react'
import type { StickerNode } from '../../types'

export function createStickerActionRows(sticker: StickerNode): ReactElement[] {
	const { TableRow } = Design
	const imageSticker = [
		StickerFormat.PNG,
		StickerFormat.APNG,
		StickerFormat.GIF,
	].includes(sticker.format_type as 1 | 2 | 4)

	if (!imageSticker) return []

	return [
		<TableRow
			key="expression-utils-clone"
			label="Clone"
			icon={<TableRowAssetIcon name="StickerPlusIcon" />}
			onPress={() => openExpressionStealer({ kind: 'sticker', sticker })}
		/>,
		<TableRow
			key="expression-utils-download"
			label="Download as image"
			icon={<TableRowAssetIcon name="DownloadIcon" />}
			onPress={() => {
				// Dismiss the sheet so it doesn't cover the share sheet.
				if (Platform.OS === 'ios') ActionSheetActionCreators.hideActionSheet()
				void downloadSticker(sticker)
			}}
		/>,
		<TableRow
			key="expression-utils-copy-image"
			label="Copy as image"
			icon={<TableRowAssetIcon name="ImageIcon" />}
			onPress={() => void copyStickerAsImage(sticker)}
		/>,
	]
}

export default function StickerActions({ sticker }: { sticker: StickerNode }) {
	return createStickerActionRows(sticker)
}
