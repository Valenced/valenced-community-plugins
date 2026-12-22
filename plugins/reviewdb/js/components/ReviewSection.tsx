import { Design } from '@valenced/discord/design'
import { FlashList as Shopify } from '@valenced/externals/shopify'
import { useCallback, useEffect, useState } from 'react'
import { getReviews } from '../lib/api'
import { getCurrentUser } from '../lib/utils'
import { useReviewDBSettings } from '../storage'
import ReviewInput from './ReviewInput'
import ReviewRow from './ReviewRow'
import type { Review, ReviewData } from '../def'

const { Card, Stack, Text } = Design

interface ReviewSectionProps {
	userId: string
}

export default function ReviewSection({ userId }: ReviewSectionProps) {
	const [data, setData] = useState<ReviewData | null>(null)

	const fetchReviews = useCallback(() => {
		getReviews(userId)
			.then(setData)
			.catch(() => setData(null))
	}, [userId])

	useEffect(() => {
		fetchReviews()
	}, [fetchReviews])

	const reviews = data?.reviews ?? []
	const reviewCount = data?.reviewCount ?? 0
	const hasExistingReview = reviews.some(
		review => review.sender.discordID === getCurrentUser()?.id,
	)
	const { showWarning } = useReviewDBSettings()
	const visibleReviews = showWarning
		? reviews
		: reviews.filter(review => review.type !== 3)

	return (
		<Card>
			<Stack spacing={8}>
				<Text variant="heading-md/semibold" color="text-strong">
					Reviews
					{reviewCount > 0 && (
						<Text variant="body-md/medium" color="text-muted">
							{` (${reviewCount})`}
						</Text>
					)}
				</Text>
				<Shopify.FlashList
					data={visibleReviews}
					keyExtractor={(item: Review) => String(item.id)}
					renderItem={({ item }: { item: Review }) => (
						<ReviewRow review={item} userId={userId} />
					)}
					ItemSeparatorComponent={() => <Stack style={{ height: 8 }} />}
					scrollEnabled={false}
				/>
				<ReviewInput
					userId={userId}
					refetch={fetchReviews}
					shouldEdit={hasExistingReview}
				/>
			</Stack>
		</Card>
	)
}
