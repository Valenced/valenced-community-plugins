import { getAssetIdByName } from '@valenced/assets'
import { Design } from '@valenced/discord/design'
import { ScrollView } from 'react-native'
import { useAuthorizationStore } from '../../lib/stores/AuthorizationStore'
import showAuthorizationModal from '../../lib/utils/showAuthorizationModal'
import DecorationPicker from '../components/DecorationPicker'

const { TableRow, TableRowGroup } = Design

export default function Settings() {
	const isAuthorized = useAuthorizationStore(state => !!state.token)
	const setToken = useAuthorizationStore(state => state.setToken)

	return (
		<ScrollView
			style={{ flex: 1 }}
			contentContainerStyle={{
				paddingBottom: 40,
				paddingVertical: 24,
				paddingHorizontal: 12,
				gap: 24,
			}}
		>
			{isAuthorized && <DecorationPicker />}
			<TableRowGroup title="Authorization">
				{!isAuthorized && (
					<TableRow
						label="Authorize with Decor"
						icon={<TableRow.Icon source={getAssetIdByName('LinkIcon')} />}
						onPress={showAuthorizationModal}
					/>
				)}
				{isAuthorized && (
					<>
						<TableRow
							label="Authorized"
							subLabel="You are logged in"
							icon={
								<TableRow.Icon source={getAssetIdByName('CircleCheckIcon')} />
							}
							disabled
						/>
						<TableRow
							variant="danger"
							label="Log out"
							subLabel="Disconnect your account from Decor"
							icon={
								<TableRow.Icon
									variant="danger"
									source={getAssetIdByName('DoorExitIcon')}
								/>
							}
							onPress={() => setToken(null)}
						/>
					</>
				)}
			</TableRowGroup>
		</ScrollView>
	)
}
