import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { callNativeMethodSync } from '@valenced/modules/native'
import { useState } from 'react'
import { Platform, ScrollView, View } from 'react-native'
import { appearance, defaults, validColor } from './style'

declare module '@valenced/modules/native' {
	interface NativeMethods {
		'hawkff.chatbubbles.style': [[number, number, string, number], null]
	}
}
const { Slider, Stack, Text, TextInput, Button } = Design
type Key = 'radius' | 'avatar' | 'opacity'
const controls: [Key, string, number][] = [
	['radius', 'Message corners', 40],
	['avatar', 'Avatar corners', 24],
	['opacity', 'Tint opacity', 45],
]

export default plugin<{ jsonStorage: typeof defaults }>({
	jsonStorage: { load: true, default: defaults },
	start({ plugin, cleanup, jsonStorage }) {
		if (Platform.OS !== 'android') {
			plugin.reportError('Chat Bubbles needs the Android message view.')
			plugin.disable()
			return
		}
		const sync = () => {
			const { radius, avatar, color, opacity } = appearance(
				jsonStorage.cache ?? {},
			)
			callNativeMethodSync('hawkff.chatbubbles.style', [
				radius,
				avatar,
				color,
				opacity,
			])
		}
		sync()
		cleanup(jsonStorage.subscribe(sync))
	},
	SettingsComponent({ api: { jsonStorage } }) {
		const [tuning, setTuning] = useState<Partial<typeof defaults>>({})
		const state = appearance({ ...jsonStorage.use(), ...tuning })
		const [color, setColor] = useState(state.color)
		return (
			<ScrollView keyboardShouldPersistTaps="handled">
				<Page spacing={16}>
					<View
						style={{
							borderRadius: state.radius,
							backgroundColor:
								state.color +
								Math.round(state.opacity * 2.55)
									.toString(16)
									.padStart(2, '0'),
							padding: 18,
						}}
					>
						<Text variant="body-md/normal">Message preview</Text>
					</View>
					<TextInput
						label="Tint"
						value={color}
						placeholder="#5865F2"
						status={validColor(color) ? 'default' : 'error'}
						errorMessage={
							validColor(color) ? undefined : 'Use a six-digit hex color.'
						}
						onChange={value => {
							setColor(value)
							if (validColor(value)) jsonStorage.set({ color: value })
						}}
					/>
					{controls.map(([key, label, max]) => (
						<Stack key={key} spacing={8}>
							<Text variant="body-md/medium">
								{label}: {state[key]}
								{key === 'opacity' ? '%' : ' dp'}
							</Text>
							<Slider
								minValue={0}
								maxValue={max}
								step={1}
								value={state[key]}
								onChange={value =>
									setTuning(previous => ({ ...previous, [key]: value }))
								}
								onChangeEnd={value => jsonStorage.set({ [key]: value })}
							/>
						</Stack>
					))}
					<Button
						text="Reset appearance"
						variant="secondary"
						onPress={() => {
							setColor(defaults.color)
							setTuning({})
							jsonStorage.set(defaults)
						}}
					/>
				</Page>
			</ScrollView>
		)
	},
})
