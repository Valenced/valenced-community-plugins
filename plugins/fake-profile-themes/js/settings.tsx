import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { Clipboard } from '@valenced/externals/react-native-clipboard'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { encode3y3, normaliseHex } from './lib/codec'
import { DefaultSettings } from './lib/settings'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings } from './lib/settings'

const { Button, TableRow, TableRowGroup, TableSwitchRow, Text, TextInput } =
	Design

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

export default function SettingsComponent({ api: { jsonStorage } }: Props) {
	const settings = jsonStorage.use() ?? DefaultSettings
	const [copied, setCopied] = useState(false)
	const [error, setError] = useState<string | null>(null)

	const primary = normaliseHex(settings.primaryColor)
	const accent = normaliseHex(settings.accentColor)

	function copy() {
		setCopied(false)
		if (!primary || !accent) {
			setError('Enter both colours as #rrggbb (or #rgb).')
			return
		}

		try {
			Clipboard.setString(encode3y3(primary, accent))
			setError(null)
			setCopied(true)
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : String(cause))
		}
	}

	return (
		<ScrollView
			style={{ flex: 1 }}
			contentContainerStyle={{ paddingBottom: 32 }}
			keyboardShouldPersistTaps="handled"
		>
			<Page>
				<TableRowGroup title="How it works">
					<TableRow
						label="Put the colours in your bio"
						subLabel="Copy the invisible code below, then paste it at the end of About Me. Other compatible clients decode it; vanilla Discord sees nothing."
					/>
					<TableSwitchRow
						label="Prefer real Nitro colours"
						subLabel="When a profile already has Nitro theme colours, leave them alone."
						value={settings.nitroFirst ?? true}
						onValueChange={nitroFirst => jsonStorage.set({ nitroFirst })}
					/>
				</TableRowGroup>

				<TableRowGroup title="Choose colours">
					<TextInput
						label="Primary"
						value={settings.primaryColor ?? DefaultSettings.primaryColor}
						placeholder="#5865f2"
						maxLength={7}
						onChange={primaryColor => {
							setCopied(false)
							void jsonStorage.set({ primaryColor })
						}}
					/>
					<TextInput
						label="Accent"
						value={settings.accentColor ?? DefaultSettings.accentColor}
						placeholder="#eb459e"
						maxLength={7}
						onChange={accentColor => {
							setCopied(false)
							void jsonStorage.set({ accentColor })
						}}
					/>
				</TableRowGroup>

				<View
					style={{
						flexDirection: 'row',
						gap: 12,
						marginHorizontal: 16,
						marginTop: 12,
					}}
				>
					<View
						style={{
							flex: 1,
							height: 56,
							borderRadius: 12,
							backgroundColor: primary ?? '#2b2d31',
						}}
					/>
					<View
						style={{
							flex: 1,
							height: 56,
							borderRadius: 12,
							backgroundColor: accent ?? '#2b2d31',
						}}
					/>
				</View>

				<View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 12 }}>
					<Button
						text={copied ? 'Copied!' : 'Copy 3y3 bio code'}
						onPress={copy}
					/>
					<Text variant="text-sm/normal" color="text-muted">
						The code is Vencord/YABDP4Nitro compatible. It is invisible, so
						paste it after the visible part of your bio and save. Your own
						profile updates on the next open.
					</Text>
					{error ? (
						<Text variant="text-sm/normal" color="text-danger">
							{error}
						</Text>
					) : null}
				</View>
			</Page>
		</ScrollView>
	)
}
