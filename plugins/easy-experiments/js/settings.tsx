import Page from '@valenced/components/Page'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { Design } from '@valenced/discord/design'
import { ReactNative } from '@valenced/react'
import { DefaultSettings } from './shared'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { PluginSettings } from './shared'

const { Stack, TableRowGroup, TableSwitchRow } = Design
const { Platform } = ReactNative

type SettingComponentProps = ComponentProps<
	PluginSettingsComponent<{ jsonStorage: PluginSettings }>
>

export default function Settings({
	api: { jsonStorage: storage },
}: SettingComponentProps) {
	const {
		accountSwitcher,
		accountSwitcherNotifs,
		animatedKeyboard,
		fastimage,
		reactCompiler,
	} = {
		...DefaultSettings,
		...storage.use(),
	}

	return (
		<Page>
			<Stack spacing={24}>
				<TableRowGroup title="Account Switcher">
					<TableSwitchRow
						icon={<TableRowAssetIcon name="UserPlusIcon" />}
						label="Account Switcher"
						subLabel="Open the account switcher in the you-bar"
						value={accountSwitcher}
						onValueChange={(enabled: boolean) =>
							storage.set({ accountSwitcher: enabled })
						}
					/>
					<TableSwitchRow
						icon={<TableRowAssetIcon name="BellIcon" />}
						label="Account Switcher Notifications"
						subLabel="Get notifications from your other accounts"
						value={accountSwitcherNotifs}
						onValueChange={(enabled: boolean) =>
							storage.set({ accountSwitcherNotifs: enabled })
						}
					/>
				</TableRowGroup>

				{Platform.OS === 'android' ? (
					<TableRowGroup title="Animated Keyboard">
						<TableSwitchRow
							icon={<TableRowAssetIcon name="KeyboardIcon" />}
							label="Keyboard Animations"
							subLabel="Enables the sliding up/down animation when opening the keyboard, like on iOS (Requires restart to take effect)"
							value={animatedKeyboard}
							onValueChange={(enabled: boolean) =>
								storage.set({ animatedKeyboard: enabled })
							}
						/>
					</TableRowGroup>
				) : (
					<></>
				)}

				<TableRowGroup title="Performance">
					{Platform.OS === 'android' ? (
						<TableSwitchRow
							icon={<TableRowAssetIcon name="ImageSparkleIcon" />}
							label="FastImage"
							subLabel="Enables FastImage for better image loading performance"
							value={fastimage}
							onValueChange={(enabled: boolean) =>
								storage.set({ fastimage: enabled })
							}
						/>
					) : (
						<></>
					)}
					<TableSwitchRow
						icon={<TableRowAssetIcon name="WrenchIcon" />}
						label="React Compiler"
						subLabel="Enables the React Compiler for better performance"
						value={reactCompiler}
						onValueChange={(enabled: boolean) =>
							storage.set({ reactCompiler: enabled })
						}
					/>
				</TableRowGroup>
			</Stack>
		</Page>
	)
}
