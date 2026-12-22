import { getAssetIdByName } from '@valenced/assets'
import {
	ActionSheetActionCreators,
	AlertActionCreators,
	ToastActionCreators,
} from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { Clipboard } from '@valenced/externals/react-native-clipboard'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { storage } from '../storage'
import { deleteReview, reportReview } from './api'
import { canModifyReview } from './utils'
import type { Review } from '../def'

const {
	ActionSheet,
	AlertActionButton,
	AlertModal,
	BottomSheetTitleHeader,
	TableRow,
	TableRowGroup,
	Text,
} = Design

const SheetKey = 'ReviewDBActionsSheet'

function showErrorToast(text: string) {
	ToastActionCreators.open('REVIEWDB_ERROR', {
		text,
		variant: 'critical',
	})
}

function confirmDeleteReview(review: Review, profileOwnerId: string) {
	AlertActionCreators.openAlert(
		'ReviewDBDeleteReview',
		<AlertModal
			title="Delete Review"
			content={
				<Text color="text-default">
					Are you sure you want to delete this review?
				</Text>
			}
			actions={
				<>
					<AlertActionButton
						text="Yes"
						variant="destructive"
						onPress={() =>
							void deleteReview(profileOwnerId, review.id).catch((e: Error) =>
								showErrorToast(e.message),
							)
						}
					/>
					<AlertActionButton text="No" variant="secondary" />
				</>
			}
		/>,
	)
}

function confirmReportReview(review: Review) {
	AlertActionCreators.openAlert(
		'ReviewDBReportReview',
		<AlertModal
			title="Report Review"
			content={
				<Text color="text-default">
					Are you sure you want to report this review?
				</Text>
			}
			actions={
				<>
					<AlertActionButton
						text="Yes"
						variant="destructive"
						onPress={() =>
							void reportReview(review.id).catch((e: Error) =>
								showErrorToast(e.message),
							)
						}
					/>
					<AlertActionButton text="No" variant="secondary" />
				</>
			}
		/>,
	)
}

function ReviewActionsSheet({
	review,
	profileOwnerId,
}: {
	review: Review
	profileOwnerId: string
}) {
	const isSystem = review.type === 3
	const authenticated = Boolean(storage.use()?.authToken)
	const close = () => ActionSheetActionCreators.hideActionSheet(SheetKey)

	return (
		<ActionSheet>
			<BottomSheetTitleHeader
				title={
					isSystem
						? 'ReviewDB System Message'
						: `Review by ${review.sender.username}`
				}
			/>
			<TableRowGroup>
				<TableRow
					label="Copy Text"
					icon={<TableRow.Icon source={getAssetIdByName('CopyIcon')} />}
					onPress={() => {
						close()
						Clipboard.setString(review.comment)
						ToastActionCreators.open('ReviewDB_Copied', {
							text: 'Copied Review Text',
							icon: lookupGeneratedIconComponent('CopyIcon'),
						})
					}}
				/>
				{authenticated &&
					!isSystem &&
					canModifyReview(review, profileOwnerId) && (
						<TableRow
							variant="danger"
							label="Delete Review"
							icon={
								<TableRow.Icon
									variant="danger"
									source={getAssetIdByName('TrashIcon')}
								/>
							}
							onPress={() => {
								close()
								confirmDeleteReview(review, profileOwnerId)
							}}
						/>
					)}
				{authenticated && !isSystem && (
					<TableRow
						variant="danger"
						label="Report Review"
						icon={
							<TableRow.Icon
								variant="danger"
								source={getAssetIdByName('FlagIcon')}
							/>
						}
						onPress={() => {
							close()
							confirmReportReview(review)
						}}
					/>
				)}
			</TableRowGroup>
		</ActionSheet>
	)
}

export default (review: Review, profileOwnerId: string) =>
	ActionSheetActionCreators.openLazy(
		Promise.resolve({ default: ReviewActionsSheet }),
		SheetKey,
		{ review, profileOwnerId },
	)
