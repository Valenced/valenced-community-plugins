import { Design } from '@valenced/discord/design'
import { openReviewActionSheet } from './ReviewActionSheet'

const { TableRow, TableRowGroup } = Design

export default function ReviewCard({ userId }: { userId: string }) {
	return (
		<TableRowGroup>
			<TableRow
				label="Reviews"
				arrow
				onPress={() => openReviewActionSheet(userId)}
			/>
		</TableRowGroup>
	)
}
