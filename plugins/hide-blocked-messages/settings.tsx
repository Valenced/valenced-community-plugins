import Page from '@valenced/components/Page'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { Design } from '@valenced/discord/design'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings } from '.'

const { TableRowGroup, TableSwitchRow } = Design

type SettingComponentProps = ComponentProps<
	PluginSettingsComponent<{ jsonStorage: Settings }>
>

export default function SettingsComponent({
	api: { jsonStorage: storage },
}: SettingComponentProps) {
	const { blocked, ignored, replies, typing } = storage.use()!

	return (
		<Page>
			<TableRowGroup>
				<TableSwitchRow
					icon={<TableRowAssetIcon name="DenyIcon" />}
					label="Hide blocked messages"
					value={blocked ?? true}
					onValueChange={blocked => storage.set({ blocked })}
				/>
				<TableSwitchRow
					icon={<TableRowAssetIcon name="EyeSlashIcon" />}
					label="Hide ignored messages"
					value={ignored ?? true}
					onValueChange={ignored => storage.set({ ignored })}
				/>
				<TableSwitchRow
					icon={<TableRowAssetIcon name="ArrowAngleLeftUpIcon" />}
					label="Hide replies"
					subLabel="Hide messages replying to blocked or ignored users."
					value={replies ?? true}
					onValueChange={replies => storage.set({ replies })}
				/>
				<TableSwitchRow
					icon={<TableRowAssetIcon name="KeyboardIcon" />}
					label="Hide typing"
					subLabel="Hide blocked or ignored users from the typing indicator."
					value={typing ?? true}
					onValueChange={typing => storage.set({ typing })}
				/>
			</TableRowGroup>
		</Page>
	)
}
