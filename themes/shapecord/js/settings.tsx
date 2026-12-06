import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { ScrollView } from 'react-native'
import { DefaultSettings } from './shared'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings, ShapePreset } from './shared'

const { Stack, TableRadioGroup, TableRadioRow } = Design

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

export default function SettingsComponent({
	api: { jsonStorage: storage, plugin },
}: Props) {
	const { preset } = storage.use() ?? DefaultSettings

	return (
		<Page>
			<ScrollView>
				<Stack spacing={24}>
					<TableRadioGroup<ShapePreset>
						title="UI style"
						defaultValue={preset}
						onChange={preset => {
							storage.set({ preset }).finally(() => plugin.requireReload())
						}}
					>
						<TableRadioRow
							label="Circle"
							subLabel="Fully rounded and circular"
							value="circle"
						/>
						<TableRadioRow
							label="Square"
							subLabel="Sharper and squared off"
							value="square"
						/>
					</TableRadioGroup>
				</Stack>
			</ScrollView>
		</Page>
	)
}
