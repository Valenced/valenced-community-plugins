import { Design } from '@valenced/discord/design'
import { ReactNative as RN } from '@valenced/react'
import ReviewBadge from './ReviewBadge'
import type { Badge } from '../def'

const { Text } = Design

interface ReviewUsernameProps {
	username: string
	badges: Badge[]
	timestamp: string
}

export default function ReviewUsername({
	username,
	badges,
	timestamp,
}: ReviewUsernameProps) {
	return (
		<RN.View
			style={{
				flexDirection: 'row',
				flexWrap: 'wrap',
				alignItems: 'center',
			}}
		>
			<Text
				variant="body-md/semibold"
				color="text-default"
				numberOfLines={1}
				style={{ flexShrink: 1 }}
			>
				{username}
			</Text>
			{badges.map((badge, index) => (
				<ReviewBadge key={`${badge.name}-${index}`} badge={badge} />
			))}
			{timestamp && (
				<Text
					variant="body-sm/medium"
					color="text-muted"
					style={{ marginLeft: 5 }}
				>
					{timestamp}
				</Text>
			)}
		</RN.View>
	)
}
