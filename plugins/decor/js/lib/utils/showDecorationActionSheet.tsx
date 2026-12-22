import { getAssetIdByName } from '@valenced/assets'
import {
	ActionSheetActionCreators,
	AlertActionCreators,
	ToastActionCreators,
} from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { Stores } from '@valenced/discord/flux'
import { Clipboard } from '@valenced/externals/react-native-clipboard'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { Image, unstable_batchedUpdates } from 'react-native'
import { CDN_URL } from '../constants'
import { useCurrentUserDecorationsStore } from '../stores/CurrentUserDecorationsStore'
import type { DiscordModules } from '@valenced/discord/types'
import type { Decoration } from '../api'

const {
	ActionSheet,
	AlertActionButton,
	AlertModal,
	BottomSheetTitleHeader,
	TableRow,
	TableRowGroup,
	Text,
} = Design

function DecorationActionSheet({ decoration }: { decoration: Decoration }) {
	const user = (
		Stores.UserStore as DiscordModules.Flux.Store<{
			getCurrentUser(): { id: string } | undefined
		}>
	).getCurrentUser()
	const close = () =>
		ActionSheetActionCreators.hideActionSheet('DecorationActionSheet')

	const deleteDecoration = () => {
		close()
		AlertActionCreators.openAlert(
			'DecorDeleteDecoration',
			<AlertModal
				title="Delete Decoration"
				content={
					<Text color="text-default">
						{`Are you sure you want to delete ${decoration.alt ?? 'this decoration'}?`}
					</Text>
				}
				actions={
					<>
						<AlertActionButton
							text="Delete"
							variant="destructive"
							onPress={() =>
								unstable_batchedUpdates(() => {
									void useCurrentUserDecorationsStore
										.getState()
										.delete(decoration)
								})
							}
						/>
						<AlertActionButton text="Cancel" variant="secondary" />
					</>
				}
			/>,
		)
	}

	return (
		<ActionSheet>
			<BottomSheetTitleHeader
				title={decoration.alt ?? 'Decoration'}
				leading={
					<Image
						source={{ uri: `${CDN_URL}/${decoration.hash}.png` }}
						style={{ width: 24, height: 24, marginRight: 8 }}
					/>
				}
			/>
			<TableRowGroup>
				<TableRow
					label="Copy Decoration Hash"
					icon={<TableRow.Icon source={getAssetIdByName('CopyIcon')} />}
					onPress={() => {
						close()
						Clipboard.setString(decoration.hash)
						ToastActionCreators.open('DECOR_COPIED_HASH', {
							text: 'Copied Decoration Hash!',
							icon: lookupGeneratedIconComponent('CopyIcon'),
						})
					}}
				/>
				{decoration.authorId === user?.id && (
					<TableRow
						label="Delete"
						variant="danger"
						icon={
							<TableRow.Icon
								variant="danger"
								source={getAssetIdByName('TrashIcon')}
							/>
						}
						onPress={deleteDecoration}
					/>
				)}
			</TableRowGroup>
		</ActionSheet>
	)
}

export default (decoration: Decoration) =>
	ActionSheetActionCreators.openLazy(
		Promise.resolve({ default: DecorationActionSheet }),
		'DecorationActionSheet',
		{ decoration },
	)
