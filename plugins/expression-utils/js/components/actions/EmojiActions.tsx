import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { ActionSheetActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { Clipboard } from '@valenced/externals/react-native-clipboard'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { useState } from 'react'
import { Platform } from 'react-native'
import { EMOJI_FACE_ICONS } from '../../common'
import { copyAsImage, downloadEmoji } from '../../utils/imageActions'
import { showToast } from '../../utils/toasts'
import { openExpressionStealer } from '../ExpressionStealerActionSheet'
import type { EmojiNode } from '../../types'

type EmojiFaceIconComponent = NonNullable<
	ReturnType<typeof lookupGeneratedIconComponent>
>

function RandomEmojiFaceIcon({
	component,
}: {
	component: EmojiFaceIconComponent
}) {
	const [IconComponent] = useState(() => component)
	return <TableRowAssetIcon IconComponent={IconComponent} />
}

function randomEmojiFaceIcon() {
	const name =
		EMOJI_FACE_ICONS[Math.floor(Math.random() * EMOJI_FACE_ICONS.length)]
	const IconComponent = lookupGeneratedIconComponent(name)
	if (!IconComponent)
		throw new Error(`Discord icon component not found: ${name}`)
	return <RandomEmojiFaceIcon component={IconComponent} />
}

function createEmojiActionHandlers(emoji: EmojiNode) {
	const animated = emoji.animated || emoji.src.includes('.gif')

	return {
		clone: () => openExpressionStealer({ kind: 'emoji', emoji }),
		copyMarkdown: () => {
			Clipboard.setString(`<${animated ? 'a' : ''}:${emoji.alt}:${emoji.id}>`)
			showToast('EXPRESSION_UTILS_COPY_MARKDOWN', 'Emoji markdown copied.')
		},
		copyUrl: () => {
			Clipboard.setString(emoji.src)
			showToast('EXPRESSION_UTILS_COPY_URL', 'URL copied.')
		},
		download: () => {
			if (Platform.OS === 'ios') ActionSheetActionCreators.hideActionSheet()
			void downloadEmoji(emoji)
		},
		copyImage: () =>
			void copyAsImage(
				emoji.src,
				`emoji-${emoji.id}.${animated ? 'gif' : 'png'}`,
			),
	}
}

export function createEmojiActionRows(emoji: EmojiNode) {
	const { TableRow } = Design
	const actions = createEmojiActionHandlers(emoji)

	return [
		<TableRow
			key="expression-utils-clone"
			label="Clone"
			icon={randomEmojiFaceIcon()}
			onPress={actions.clone}
		/>,
		<TableRow
			key="expression-utils-copy-markdown"
			label="Copy markdown"
			icon={<TableRowAssetIcon name="TextIcon" />}
			onPress={actions.copyMarkdown}
		/>,
		<TableRow
			key="expression-utils-copy-url"
			label="Copy URL"
			icon={<TableRowAssetIcon name="LinkIcon" />}
			onPress={actions.copyUrl}
		/>,
		<TableRow
			key="expression-utils-download"
			label="Download as image"
			icon={<TableRowAssetIcon name="DownloadIcon" />}
			onPress={actions.download}
		/>,
		<TableRow
			key="expression-utils-copy-image"
			label="Copy as image"
			icon={<TableRowAssetIcon name="ImageIcon" />}
			onPress={actions.copyImage}
		/>,
	]
}

export default function EmojiActions({ emoji }: { emoji: EmojiNode }) {
	return (
		<Design.TableRowGroup hasIcons>
			{createEmojiActionRows(emoji)}
		</Design.TableRowGroup>
	)
}
