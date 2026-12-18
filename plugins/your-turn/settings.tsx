// Imports
import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { DefaultSettings } from './shared'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings } from './shared'

// Types
type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

// Variables
const { TableRadioGroup, TableRadioRow } = Design

// Functions
export default function SettingsComponent({
	api: { jsonStorage: storage },
}: Props) {
	const { minimum } = { ...DefaultSettings, ...storage.use() }

	return (
		<Page>
			<TableRadioGroup
				title="Tell me for"
				defaultValue={minimum}
				onChange={(minimum: string) => storage.set({ minimum })}
			>
				<TableRadioRow label="Any slowmode" value="0" />
				<TableRadioRow label="10 seconds or longer" value="10" />
				<TableRadioRow label="1 minute or longer" value="60" />
			</TableRadioGroup>
		</Page>
	)
}
