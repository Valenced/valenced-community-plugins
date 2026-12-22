import { ToastActionCreators } from '@valenced/discord/actions'
import { ReactNative as RN } from '@valenced/react'
import type { Badge } from '../def'

interface ReviewBadgeProps {
	badge: Badge
}

export default function ReviewBadge({ badge }: ReviewBadgeProps) {
	return (
		<RN.Pressable
			style={{ marginLeft: 4 }}
			onPress={() => {
				ToastActionCreators.open(`ReviewDB_Badge_${badge.name}`, {
					text: badge.name,
					icon: { alt: badge.name, src: badge.icon, type: 'emoji' },
				})
			}}
		>
			<RN.Image source={{ uri: badge.icon, width: 16, height: 16 }} />
		</RN.Pressable>
	)
}
