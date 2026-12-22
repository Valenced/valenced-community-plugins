import { ToastActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { ReactNative as RN } from '@valenced/react'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { useState } from 'react'
import { deleteReviewVote, voteReview } from '../lib/api'
import showReviewActionSheet from '../lib/showReviewActionSheet'
import {
	findAssetId,
	getCurrentUser,
	openUserProfile,
	useThemedColor,
} from '../lib/utils'
import { useReviewDBSettings } from '../storage'
import ReviewUsername from './ReviewUsername'
import type { Review } from '../def'

const { Card, Stack, Text } = Design

const styles = {
	avatar: {
		height: 36,
		width: 36,
		borderRadius: 18,
	},
	content: {
		flex: 1,
		minWidth: 0,
	},
	voteColumn: {
		flexDirection: 'row' as const,
		alignItems: 'center' as const,
		gap: 4,
	},
	voteButtons: {
		flexDirection: 'column' as const,
		alignItems: 'center' as const,
		justifyContent: 'center' as const,
	},
	voteButton: {
		width: 20,
		height: 20,
		alignItems: 'center' as const,
		justifyContent: 'center' as const,
		borderRadius: 4,
	},
	voteArrow: {
		width: 14,
		height: 14,
	},
	voteScore: {
		minWidth: 20,
		textAlign: 'center' as const,
	},
}

interface ReviewRowProps {
	review: Review
	userId: string
}

function showToast(text: string) {
	ToastActionCreators.open('ReviewDB_VoteError', {
		text,
		variant: 'critical',
		icon: lookupGeneratedIconComponent('CircleErrorIcon'),
	})
}

export default function ReviewRow({ review, userId }: ReviewRowProps) {
	const { authToken } = useReviewDBSettings()
	const [localVote, setLocalVote] = useState<boolean | null>(
		review.userVote ?? null,
	)
	const [score, setScore] = useState(review.score ?? 0)
	const [isVoting, setIsVoting] = useState(false)

	const timestamp =
		review.type !== 3
			? new Date(review.timestamp * 1000).toLocaleDateString()
			: ''

	const mutedColor = useThemedColor('TEXT_MUTED')
	const positiveColor = useThemedColor('TEXT_FEEDBACK_POSITIVE')
	const dangerColor = useThemedColor('TEXT_FEEDBACK_CRITICAL')

	const arrowUp = findAssetId('ArrowLargeUpIcon')
	const arrowDown = findAssetId('ArrowLargeDownIcon')

	const submitVote = async (isUpvote: boolean) => {
		if (isVoting) return

		if (review.sender.discordID === getCurrentUser()?.id) {
			showToast('You cannot vote on your own review.')
			return
		}

		if (!authToken) {
			showToast('You must be authenticated to vote.')
			return
		}

		const direction = isUpvote ? 1 : -1
		setIsVoting(true)

		try {
			if (localVote === isUpvote) {
				if (await deleteReviewVote(review.id)) {
					setLocalVote(null)
					setScore(current => current - direction)
				}
			} else if (await voteReview(review.id, isUpvote)) {
				setLocalVote(isUpvote)
				setScore(
					current => current + (localVote === null ? direction : direction * 2),
				)
			}
		} catch (err) {
			showToast(err instanceof Error ? err.message : 'Failed to vote.')
		} finally {
			setIsVoting(false)
		}
	}

	return (
		<Card variant="secondary">
			<RN.Pressable
				style={({ pressed }) => (pressed ? { opacity: 0.6 } : undefined)}
				onPress={() => openUserProfile(review.sender.discordID)}
				onLongPress={() => showReviewActionSheet(review, userId)}
			>
				<Stack direction="horizontal" spacing={8} align="center">
					<RN.Image
						style={styles.avatar}
						source={{ uri: review.sender.profilePhoto }}
					/>
					<Stack spacing={2} style={styles.content}>
						<ReviewUsername
							username={review.sender.username}
							badges={review.sender.badges}
							timestamp={timestamp}
						/>
						<Text variant="body-sm/normal" color="text-default">
							{review.comment}
						</Text>
					</Stack>
					{review.type !== 3 && review.id !== 0 && arrowUp && arrowDown && (
						<RN.View style={styles.voteColumn}>
							<Text
								variant="body-md/semibold"
								color={
									score > 0
										? 'text-feedback-positive'
										: score < 0
											? 'text-feedback-critical'
											: 'text-default'
								}
								style={styles.voteScore}
							>
								{score}
							</Text>
							<RN.View style={styles.voteButtons}>
								{[true, false].map(isUpvote => (
									<RN.Pressable
										key={isUpvote ? 'up' : 'down'}
										style={styles.voteButton}
										disabled={isVoting}
										onPress={() => submitVote(isUpvote)}
									>
										<RN.Image
											style={[
												styles.voteArrow,
												{
													tintColor:
														localVote === isUpvote
															? isUpvote
																? positiveColor
																: dangerColor
															: mutedColor,
												},
											]}
											source={isUpvote ? arrowUp : arrowDown}
										/>
									</RN.Pressable>
								))}
							</RN.View>
						</RN.View>
					)}
				</Stack>
			</RN.Pressable>
		</Card>
	)
}
