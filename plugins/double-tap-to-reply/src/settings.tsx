import Page from '@valenced/components/Page'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { Design } from '@valenced/discord/design'
import { ScrollView } from 'react-native'
import { DEFAULT_SETTINGS } from './types'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { DoubleTapSettings } from './types'

type SettingsProps = ComponentProps<
	PluginSettingsComponent<{ jsonStorage: DoubleTapSettings }>
>

export default function SettingsComponent({
	api: { jsonStorage: storage },
}: SettingsProps) {
	const { Stack, TableRow, TableRowGroup, TableSwitchRow } = Design
	const settings = storage.use() ?? DEFAULT_SETTINGS

	return (
		<Page>
			<ScrollView
				showsVerticalScrollIndicator={false}
				contentContainerStyle={{ paddingBottom: 24 }}
			>
				<Stack spacing={24}>
					<TableRowGroup>
						<TableRow
							label="Double-tap behavior"
							subLabel="While enabled, this plugin replaces Discord's built-in double-tap to react with reply or edit. Disable the plugin to restore double-tap reactions."
							icon={<TableRowAssetIcon name="CircleInformationIcon" />}
						/>
					</TableRowGroup>
					<TableRowGroup>
						<TableSwitchRow
							label="Edit Own Messages"
							subLabel="Edit your own messages on double-tap instead of replying"
							value={settings.editOwnMessages}
							onValueChange={edit => storage.set({ editOwnMessages: edit })}
						/>
					</TableRowGroup>
				</Stack>
			</ScrollView>
		</Page>
	)
}
