import { ToastActionCreators } from '@valenced/discord/actions'
import { Image } from 'react-native'
import { CDN_URL } from '../../lib/constants'
import { useCurrentUserDecorationsStore } from '../../lib/stores/CurrentUserDecorationsStore'
import decorationToString from '../../lib/utils/decorationToString'
import showDecorationActionSheet from '../../lib/utils/showDecorationActionSheet'
import Card from './Card'
import type { Decoration } from '../../lib/api'

export default function DecorationCard({
	decoration,
	onPress = undefined,
	selectable = undefined,
	disabled = undefined,
}: {
	decoration: Decoration
	onPress?: () => void
	selectable?: boolean
	disabled?: boolean
}) {
	const selectedDecoration = useCurrentUserDecorationsStore(
		s => s.selectedDecoration,
	)
	const select = useCurrentUserDecorationsStore(s => s.select)

	selectable ??= decoration.reviewed === null || decoration.reviewed === true
	onPress ??= selectable
		? () => select(decoration)
		: () =>
				ToastActionCreators.open('DECOR_NOT_APPROVED', {
					text: 'This decoration has not been approved yet.',
				})
	const selected = selectedDecoration?.hash === decoration.hash

	return (
		<Card
			onPress={onPress}
			onLongPress={() => showDecorationActionSheet(decoration)}
			selected={selected}
			disabled={disabled}
			lookDisabled={!selectable}
		>
			<Image
				source={{ uri: `${CDN_URL}/${decorationToString(decoration)}.png` }}
				style={{ width: 56, height: 56 }}
				resizeMode="contain"
			/>
		</Card>
	)
}
