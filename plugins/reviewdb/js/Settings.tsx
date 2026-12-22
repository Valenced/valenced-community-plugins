import Page from '@valenced/components/Page'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { Design } from '@valenced/discord/design'
import showAuthModal from './lib/showAuthModal'
import { DefaultSettings } from './storage'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings } from './storage'

const { Stack, TableRow, TableRowGroup, TableSwitchRow } = Design

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

export default function SettingsComponent({
	api: { jsonStorage: storage },
}: Props) {
	const { authToken, useThemedSend, showWarning } = {
		...DefaultSettings,
		...storage.use(),
	}
	const isAuthenticated = authToken.length !== 0

	return (
		<Page>
			<Stack spacing={24}>
				<TableRowGroup title="Authentication">
					<TableRow
						label="Authenticate with ReviewDB"
						icon={<TableRowAssetIcon name="CopyIcon" />}
						arrow
						disabled={isAuthenticated}
						onPress={showAuthModal}
					/>
					<TableRow
						variant={isAuthenticated ? 'danger' : undefined}
						label="Log out of ReviewDB"
						subLabel="Note that this does not remove ReviewDB from your Authorized Apps page in Discord."
						icon={
							<TableRowAssetIcon
								name="DoorExitIcon"
								variant={isAuthenticated ? 'danger' : undefined}
							/>
						}
						disabled={!isAuthenticated}
						onPress={() => storage.set({ authToken: '' })}
					/>
				</TableRowGroup>
				<TableRowGroup title="Settings">
					<TableSwitchRow
						label="Use profile-themed send button"
						subLabel="Controls whether the review send button should attempt to match the user's profile colors."
						icon={<TableRowAssetIcon name="PaintbrushThinIcon" />}
						value={useThemedSend}
						onValueChange={useThemedSend => storage.set({ useThemedSend })}
					/>
					<TableSwitchRow
						label="Show Warning"
						subLabel="Show the warning to be respectful at the top of the reviews list."
						icon={<TableRowAssetIcon name="WarningIcon" />}
						value={showWarning}
						onValueChange={showWarning => storage.set({ showWarning })}
					/>
				</TableRowGroup>
			</Stack>
		</Page>
	)
}
