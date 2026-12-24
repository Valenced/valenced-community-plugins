import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { DefaultSettings, MessageNotifications } from './shared'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings } from './shared'

const { TableCheckboxRow, TableRadioGroup, TableRadioRow, TableRowGroup } =
	Design

type SettingComponentProps = ComponentProps<
	PluginSettingsComponent<{ jsonStorage: Settings }>
>

export default function SettingsComponent({
	api: { jsonStorage: storage },
}: SettingComponentProps) {
	const {
		muted,
		messageNotifications,
		suppressEveryone,
		suppressRoles,
		suppressHighlights,
		muteEvents,
		muteMobilePush,
		showAllChannels,
		hideVoiceNames,
	} = {
		...DefaultSettings,
		...storage.use(),
	}

	return (
		<Page>
			<TableRowGroup title="When joining a server">
				<TableCheckboxRow
					label="Mute server"
					value="muted"
					checked={muted}
					onPress={() => storage.set({ muted: !muted })}
				/>
				<TableCheckboxRow
					label="Suppress @everyone and @here"
					value="suppressEveryone"
					checked={suppressEveryone}
					onPress={() => storage.set({ suppressEveryone: !suppressEveryone })}
				/>
				<TableCheckboxRow
					label="Suppress all role @mentions"
					value="suppressRoles"
					checked={suppressRoles}
					onPress={() => storage.set({ suppressRoles: !suppressRoles })}
				/>
				<TableCheckboxRow
					label="Suppress highlights"
					value="suppressHighlights"
					checked={suppressHighlights}
					onPress={() =>
						storage.set({ suppressHighlights: !suppressHighlights })
					}
				/>
				<TableCheckboxRow
					label="Mute new events"
					value="muteEvents"
					checked={muteEvents}
					onPress={() => storage.set({ muteEvents: !muteEvents })}
				/>
				<TableCheckboxRow
					label="Mute mobile push notifications"
					value="muteMobilePush"
					checked={muteMobilePush}
					onPress={() => storage.set({ muteMobilePush: !muteMobilePush })}
				/>
				<TableCheckboxRow
					label="Show all channels"
					value="showAllChannels"
					checked={showAllChannels}
					onPress={() => storage.set({ showAllChannels: !showAllChannels })}
				/>
				<TableCheckboxRow
					label="Hide names in voice channels"
					value="hideVoiceNames"
					checked={hideVoiceNames}
					onPress={() => storage.set({ hideVoiceNames: !hideVoiceNames })}
				/>
			</TableRowGroup>
			<TableRadioGroup
				title="Server notification settings"
				defaultValue={messageNotifications}
				onChange={(messageNotifications: MessageNotifications) =>
					storage.set({ messageNotifications })
				}
			>
				<TableRadioRow
					label="All messages"
					value={MessageNotifications.AllMessages}
				/>
				<TableRadioRow
					label="Only @mentions"
					value={MessageNotifications.OnlyMentions}
				/>
				<TableRadioRow
					label="Nothing"
					value={MessageNotifications.NoMessages}
				/>
				<TableRadioRow
					label="Server default"
					value={MessageNotifications.ServerDefault}
				/>
			</TableRadioGroup>
		</Page>
	)
}
