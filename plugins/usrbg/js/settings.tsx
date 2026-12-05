import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { useSyncExternalStore } from 'react'
import { ScrollView } from 'react-native'
import { getStatus, refreshUsrbg, subscribeStatus } from './lib/cache'
import { DefaultSettings } from './lib/settings'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings } from './lib/settings'

const { TableRow, TableRowGroup, TableSwitchRow, Text } = Design

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

function statusLabel(count: number, updatedAt: number, error?: string) {
	if (error) return error
	if (!updatedAt) return 'Not downloaded yet.'
	const users = count.toLocaleString()
	const when = new Date(updatedAt).toLocaleString()
	return `${users} users · updated ${when}`
}

export default function SettingsComponent({ api: { jsonStorage } }: Props) {
	const settings = jsonStorage.use() ?? DefaultSettings
	const status = useSyncExternalStore(subscribeStatus, getStatus)

	return (
		<ScrollView
			style={{ flex: 1 }}
			contentContainerStyle={{ paddingBottom: 32 }}
		>
			<Page>
				<TableRowGroup title="Banner source">
					<TableSwitchRow
						label="Prefer real Nitro banners"
						subLabel="When a profile already has a Nitro banner, keep it instead of the USRBG one."
						value={settings.nitroFirst ?? true}
						onValueChange={nitroFirst => jsonStorage.set({ nitroFirst })}
					/>
					<TableSwitchRow
						label="Update on metered connections"
						subLabel="The database is a few megabytes; leave this off to save mobile data."
						value={settings.updateOnMetered ?? false}
						onValueChange={updateOnMetered =>
							jsonStorage.set({ updateOnMetered })
						}
					/>
				</TableRowGroup>

				<TableRowGroup title="Database">
					<TableRow
						label="USRBG list"
						subLabel={statusLabel(status.count, status.updatedAt, status.error)}
					/>
					<TableRow
						label={status.fetching ? 'Refreshing…' : 'Refresh now'}
						subLabel="Download the latest banner list."
						arrow
						disabled={status.fetching}
						onPress={() => refreshUsrbg(settings)}
					/>
				</TableRowGroup>

				<Text
					variant="text-sm/normal"
					color="text-muted"
					style={{ marginHorizontal: 16, marginTop: 12 }}
				>
					USRBG is display-side only. It never uploads or changes your banner,
					and profiles that do not have an entry keep their normal banner.
				</Text>
			</Page>
		</ScrollView>
	)
}
