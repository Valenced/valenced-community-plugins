import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { DefaultSettings } from './shared'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings } from './shared'

const { TableRowGroup, TableSwitchRow } = Design

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

export default function SettingsComponent({
	api: { jsonStorage: storage },
}: Props) {
	const { profiles, members, dms } = { ...DefaultSettings, ...storage.use() }

	return (
		<Page>
			<TableRowGroup title="Show in">
				<TableSwitchRow
					label="Profiles"
					value={profiles}
					onValueChange={profiles => storage.set({ profiles })}
				/>
				<TableSwitchRow
					label="Member lists"
					value={members}
					onValueChange={members => storage.set({ members })}
				/>
				<TableSwitchRow
					label="Direct messages"
					value={dms}
					onValueChange={dms => storage.set({ dms })}
				/>
			</TableRowGroup>
		</Page>
	)
}
