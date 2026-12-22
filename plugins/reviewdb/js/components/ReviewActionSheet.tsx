import { ActionSheetActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { ScrollView } from 'react-native'
import ReviewSection from './ReviewSection'

const { ActionSheet, BottomSheetTitleHeader } = Design

const SheetKey = 'ReviewDBActionSheet'

export default function ReviewActionSheet({ userId }: { userId: string }) {
	return (
		<ActionSheet>
			<BottomSheetTitleHeader title="Reviews" />
			<ScrollView contentContainerStyle={{ paddingBottom: 12, gap: 12 }}>
				<ReviewSection userId={userId} />
			</ScrollView>
		</ActionSheet>
	)
}

export function openReviewActionSheet(userId: string) {
	ActionSheetActionCreators.openLazy(
		Promise.resolve({ default: ReviewActionSheet }),
		SheetKey,
		{ userId },
	)
}
