import {
	ActionSheetActionCreators,
	ToastActionCreators,
} from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { Clipboard } from '@valenced/externals/react-native-clipboard'
import { snapshot } from './snapshot'
import type { Message } from './snapshot'

const { BottomSheet, BottomSheetTitleHeader, Button, Stack, Text } = Design

function MessageDetails({ json }: { json: string }) {
	return (
		<BottomSheet
			scrollable
			header={<BottomSheetTitleHeader title="Message JSON" />}
		>
			<Stack spacing={16} style={{ paddingHorizontal: 16 }}>
				<Button
					text="Copy JSON"
					variant="secondary"
					onPress={() => {
						Clipboard.setString(json)
						ToastActionCreators.open('MESSAGE_JSON_COPIED', {
							variant: 'success',
							text: 'Message JSON copied.',
						})
					}}
				/>
				<Text variant="body-sm/normal" selectable>
					{json}
				</Text>
			</Stack>
		</BottomSheet>
	)
}

function open(message: Message) {
	const json = snapshot(message)
	if (json)
		ActionSheetActionCreators.openLazy(
			Promise.resolve({ default: MessageDetails }),
			'hawkff.view-raw',
			{ json },
			'stack',
		)
}

export default plugin({
	start({ cleanup, unscoped }) {
		let started = true
		cleanup(
			() => {
				started = false
			},
			unscoped.ActionSheetPatcher.registerActionSheetPatch<{
				message?: Message
			}>('MessageLongPressActionSheet', (groups, props) => {
				const message = props?.message
				if (
					!message ||
					groups.some(group => group?.key === 'hawkff.view-raw') ||
					snapshot(message) === undefined
				)
					return
				groups.push(
					<Design.ActionSheetRow.Group key="hawkff.view-raw">
						<Design.ActionSheetRow
							label="View message JSON"
							onPress={() => {
								if (started) open(message)
							}}
						/>
					</Design.ActionSheetRow.Group>,
				)
			}),
		)
	},
})
