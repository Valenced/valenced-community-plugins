import { ActionSheetActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { onFluxEventDispatched, Stores } from '@valenced/discord/flux'
import { callNativeMethod } from '@valenced/modules/native'
import { useEffect, useRef, useState } from 'react'
import { Alert, Image, Platform } from 'react-native'
import { cardFor, unchanged } from './quote'
import type { DiscordModules } from '@valenced/discord/types'
import type { Card, Message } from './quote'

declare module '@valenced/modules/native' {
	interface NativeMethods {
		'hawkff.quoter.png': [
			[text: string, author: string, light: boolean, save: boolean],
			string,
		]
	}
}

type Store<T> = DiscordModules.Flux.Store<T>
const account = () =>
	(
		Stores.UserStore as Store<{ getCurrentUser(): { id: string } | undefined }>
	)?.getCurrentUser?.()?.id
const stored = (message: Message) =>
	(
		Stores.MessageStore as Store<{
			getMessage(channel: string, id: string): Message | undefined
		}>
	)?.getMessage?.(message.channel_id, message.id)
const key = 'hawkff.quoter.preview'
const {
	BottomSheet,
	BottomSheetTitleHeader,
	TableRowGroup,
	TableSwitchRow,
	Button,
	Stack,
	Text,
} = Design

function Preview({ card, active }: { card: Card; active: () => boolean }) {
	const [light, setLight] = useState(false)
	const [png, setPng] = useState<string>()
	const [failed, setFailed] = useState(false)
	const [busy, setBusy] = useState(false)
	const mounted = useRef(true)
	const saving = useRef(false)
	// MediaStore relative paths need Android 10.
	const canExport = Number(Platform.Version) >= 29
	useEffect(() => {
		mounted.current = true
		return () => {
			mounted.current = false
		}
	}, [])
	useEffect(() => {
		if (!active()) return
		let current = true
		setFailed(false)
		callNativeMethod('hawkff.quoter.png', [
			card.text,
			card.author,
			light,
			false,
		]).then(
			uri => {
				if (current && active()) setPng(uri)
			},
			() => {
				if (current) setFailed(true)
			},
		)
		return () => {
			current = false
		}
	}, [active, card, light])
	const save = async () => {
		if (saving.current || !mounted.current || !active()) return
		saving.current = true
		setBusy(true)
		try {
			await callNativeMethod('hawkff.quoter.png', [
				card.text,
				card.author,
				light,
				true,
			])
			if (mounted.current && active()) Alert.alert('Saved to Pictures')
		} catch {
			if (mounted.current && active())
				Alert.alert('Could not export this quote.')
		} finally {
			saving.current = false
			if (mounted.current) setBusy(false)
		}
	}
	const confirm = () => {
		if (!active())
			return Alert.alert('The message changed. Reopen it to create a quote.')
		Alert.alert(
			'Save this quote to Pictures?',
			'The image includes the message text and the author’s display name.',
			[
				{ text: 'Cancel', style: 'cancel' },
				{ text: 'Save', onPress: save },
			],
		)
	}
	return (
		<BottomSheet
			scrollable
			header={<BottomSheetTitleHeader title="Quote card" />}
		>
			<Stack spacing={16}>
				{png ? (
					<Image
						accessible
						accessibilityLabel={`${card.text} · ${card.author}`}
						resizeMode="contain"
						source={{ uri: png }}
						style={{ width: '100%', aspectRatio: 0.8 }}
					/>
				) : (
					<Text variant="body-md/normal">
						{failed ? 'Could not render this message.' : 'Preparing preview…'}
					</Text>
				)}
				<TableRowGroup>
					<TableSwitchRow
						label="Light background"
						value={light}
						onValueChange={value => {
							if (!busy) {
								setPng(undefined)
								setLight(value)
							}
						}}
					/>
				</TableRowGroup>
				{canExport ? (
					<Button
						variant="primary"
						text="Save PNG"
						disabled={busy || !png}
						onPress={confirm}
					/>
				) : (
					<Text variant="body-sm/medium" color="text-muted">
						Saving the image requires Android 10 or later.
					</Text>
				)}
			</Stack>
		</BottomSheet>
	)
}

export default plugin({
	start({ cleanup, plugin, unscoped: { ActionSheetPatcher: sheets } }) {
		if (Platform.OS !== 'android') {
			plugin.reportError('Quoter renders cards with Android graphics.')
			plugin.disable()
			return
		}
		let started = true
		let selected: { id: string; owner: string } | undefined
		let revision = 0
		function close() {
			if (!selected) return
			selected = undefined
			revision++
			Promise.resolve().then(() => {
				if (!selected) ActionSheetActionCreators.hideActionSheet(key)
			})
		}
		function open(message: Message) {
			const owner = account()
			const card = cardFor(message)
			if (
				!owner ||
				!message.author ||
				!card ||
				!unchanged(message, stored(message))
			)
				return
			const original: Message = {
				id: message.id,
				channel_id: message.channel_id,
				content: message.content,
				author: { id: message.author.id, username: card.author },
			}
			selected = { id: message.id, owner }
			const epoch = ++revision
			const active = () =>
				epoch === revision &&
				account() === owner &&
				!!selected &&
				unchanged(original, stored(original))
			const Sheet = () =>
				active() ? <Preview card={card} active={active} /> : null
			ActionSheetActionCreators.openLazy(
				Promise.resolve({ default: Sheet }),
				key,
				{},
				'stack',
			)
		}
		cleanup(
			() => {
				started = false
			},
			close,
			onFluxEventDispatched('LOGOUT', event => {
				close()
				return event
			}),
			onFluxEventDispatched<{ user?: { id?: string } }>(
				'CONNECTION_OPEN',
				event => {
					if (selected && selected.owner !== (event.user?.id ?? account()))
						close()
					return event
				},
			),
			onFluxEventDispatched<{ id: string }>('MESSAGE_DELETE', event => {
				if (event.id === selected?.id) close()
				return event
			}),
			onFluxEventDispatched<{ ids: string[] }>('MESSAGE_DELETE_BULK', event => {
				if (selected && event.ids?.includes(selected.id)) close()
				return event
			}),
			onFluxEventDispatched<{ message?: Partial<Message> }>(
				'MESSAGE_UPDATE',
				event => {
					const changed = event.message
					if (
						selected &&
						changed?.id === selected.id &&
						(changed.content !== undefined ||
							changed.flags !== undefined ||
							changed.attachments !== undefined)
					)
						close()
					return event
				},
			),
			sheets.registerActionSheetPatch<{ message?: Message }>(
				'MessageLongPressActionSheet',
				(groups, props) => {
					const message = props?.message
					if (
						!message?.id ||
						groups.some(group => group?.key === 'hawkff.quoter') ||
						!cardFor(message) ||
						!unchanged(message, stored(message))
					)
						return
					groups.push(
						<Design.ActionSheetRow.Group key="hawkff.quoter">
							<Design.ActionSheetRow
								label="Create quote card"
								onPress={() => {
									if (started) open(message)
								}}
							/>
						</Design.ActionSheetRow.Group>,
					)
				},
			),
		)
	},
})
