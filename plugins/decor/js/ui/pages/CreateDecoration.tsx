import { getAssetIdByName } from '@valenced/assets'
import { ToastActionCreators } from '@valenced/discord/actions'
import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { ReactNativeSafeAreaContext } from '@valenced/externals/react-native-safe-area-context'
import { ReactNavigationNative } from '@valenced/externals/react-navigation'
import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { proxify } from '@valenced/utils/proxy'
import { useEffect, useState } from 'react'
import { Linking, Platform, Pressable, ScrollView, View } from 'react-native'
import { RAW_SKU_ID } from '../../lib/constants'
import { useCurrentUserDecorationsStore } from '../../lib/stores/CurrentUserDecorationsStore'
import readFileAsBase64 from '../../lib/utils/readFileAsBase64'
import AvatarDecorationPreviews from '../components/AvatarDecorationPreviews'

interface ImagePickerAsset {
	uri: string
	fileName: string
	type: string
}

interface ImagePicker {
	launchImageLibrary(
		options: { mediaType: 'photo' },
		callback: (res: {
			didCancel?: boolean
			assets?: ImagePickerAsset[]
		}) => void,
	): void
}

const { Button, Stack, TableRow, TableRowGroup, Text, TextInput } = Design

const GUIDELINES_URL =
	'https://github.com/decor-discord/.github/blob/main/GUIDELINES.md'

const useStyles = proxify(() =>
	Design.createStyles({
		root: {
			flex: 1,
			backgroundColor: Tokens.default.colors.BACKGROUND_PRIMARY,
		},
		content: {
			paddingHorizontal: 16,
			paddingVertical: 24,
			gap: 16,
		},
		footer: {
			paddingHorizontal: 16,
			paddingTop: 12,
			gap: 8,
		},
		guidelinesText: {
			paddingHorizontal: 16,
			paddingTop: 4,
		},
	}),
)

export default function CreateDecoration() {
	const [asset, setAsset] = useState<ImagePickerAsset | null>(null)
	const [alt, setAlt] = useState('')
	const [creating, setCreating] = useState(false)
	const [error, setError] = useState<Error | null>(null)

	useEffect(() => {
		if (error) setError(null)
	}, [asset])

	const insets = ReactNativeSafeAreaContext.useSafeAreaInsets()
	const navigation = ReactNavigationNative.useNavigation()
	const createDecoration = useCurrentUserDecorationsStore(state => state.create)
	const styles = useStyles()

	const isDisabled =
		!asset || !alt.trim() || asset.type !== 'image/png' || !!error

	return (
		<View style={styles.root}>
			<ScrollView
				contentContainerStyle={{ flexGrow: 1 }}
				keyboardShouldPersistTaps="handled"
				automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
			>
				<View style={styles.content}>
					<AvatarDecorationPreviews
						pendingAvatarDecoration={
							asset ? { asset: asset.uri, skuId: RAW_SKU_ID } : null
						}
					/>

					{error && (
						<Text
							variant={'body-sm/medium' as any}
							color="text-feedback-critical"
						>
							{error.message}
						</Text>
					)}

					<Stack spacing={4}>
						<TableRowGroup title="Image">
							<TableRow
								label="Select Image"
								subLabel={
									asset?.fileName ?? 'No image selected — tap to browse'
								}
								icon={<TableRow.Icon source={getAssetIdByName('ImageIcon')} />}
								trailing={
									asset ? (
										<Pressable
											onPress={() => setAsset(null)}
											hitSlop={8}
											style={{ padding: 4 }}
										>
											<TableRow.Icon source={getAssetIdByName('CircleXIcon')} />
										</Pressable>
									) : undefined
								}
								arrow={!asset}
								onPress={() => {
									const [imagePicker] = lookupModule(
										withProps<ImagePicker>('launchImageLibrary'),
									)
									imagePicker?.launchImageLibrary(
										{ mediaType: 'photo' },
										ret => {
											if (!ret || ret.didCancel) return
											const picked = ret.assets?.[0]
											if (picked) setAsset(picked)
										},
									)
								}}
							/>
						</TableRowGroup>
						<Text
							variant={'body-sm/medium' as any}
							color="text-muted"
							style={styles.guidelinesText}
						>
							File must be a PNG or APNG.
							{Platform.OS === 'android'
								? ' APNGs will not animate in the preview on Android.'
								: ''}
						</Text>
					</Stack>

					<TextInput
						label="Decoration Name"
						placeholder="e.g. Companion Cube"
						value={alt}
						onChange={setAlt}
						returnKeyType="done"
					/>

					<Text
						variant={'body-sm/medium' as any}
						color="text-muted"
						style={styles.guidelinesText}
					>
						Make sure your decoration does not violate{' '}
						<Text
							color="text-link"
							onPress={() => Linking.openURL(GUIDELINES_URL)}
						>
							the guidelines
						</Text>{' '}
						before submitting.
					</Text>
				</View>
			</ScrollView>

			<View
				style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 24) }]}
			>
				<Button
					text={creating ? 'Creating…' : 'Create Decoration'}
					size="lg"
					variant="primary"
					loading={creating}
					disabled={isDisabled}
					onPress={async () => {
						setCreating(true)
						try {
							let uri: string
							if (Platform.OS === 'ios') {
								uri =
									'data:' +
									asset!.type +
									';base64,' +
									(await readFileAsBase64(asset!.uri))
							} else {
								uri = asset!.uri
							}
							await createDecoration({
								uri,
								fileName: asset!.fileName,
								fileType: asset!.type,
								alt,
							})
							navigation.goBack()
							ToastActionCreators.open('DECOR_DECORATION_CREATED', {
								text: 'Decoration created and pending review.',
								icon: lookupGeneratedIconComponent(
									'CircleCheckIcon',
									'CircleCheckIcon-secondary',
									'CircleCheckIcon-primary',
								),
							})
						} catch (e) {
							setError(e as Error)
							setCreating(false)
						}
					}}
				/>
			</View>
		</View>
	)
}
