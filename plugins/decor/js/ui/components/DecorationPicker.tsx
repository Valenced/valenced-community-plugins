import { getAssetIdByName } from '@valenced/assets'
import { Design } from '@valenced/discord/design'
import { ReactNavigationNative } from '@valenced/externals/react-navigation'
import { lookupModule } from '@valenced/modules/finders'
import { withName, withProps } from '@valenced/modules/finders/filters'
import { proxify } from '@valenced/utils/proxy'
import { useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { getPresets } from '../../lib/api'
import { RouteNames } from '../../lib/constants'
import { useAuthorizationStore } from '../../lib/stores/AuthorizationStore'
import { useCurrentUserDecorationsStore } from '../../lib/stores/CurrentUserDecorationsStore'
import discordifyDecoration from '../../lib/utils/discordifyDecoration'
import AvatarDecorationPreviews from './AvatarDecorationPreviews'
import type { Preset as PresetInterface } from '../../lib/api'

const { TableRow, TableRowGroup, Text } = Design

const useStyles = proxify(() =>
	Design.createStyles({
		selectedMetaContainer: {
			paddingHorizontal: 4,
			paddingVertical: 8,
			gap: 2,
		},
	}),
)

interface Parser {
	parse(text: string, allowLinks?: boolean): any
	parseToAST: unknown
}

type ShowUserProfileActionSheet = (opts: { userId: string }) => void

export default function DecorationPicker() {
	const [loading, setLoading] = useState<boolean | null>(false)
	const [presets, setPresets] = useState<PresetInterface[]>([])
	const {
		decorations,
		selectedDecoration,
		fetch: fetchUserDecorations,
		clear: clearUserDecorations,
		select: selectDecoration,
	} = useCurrentUserDecorationsStore()

	const { isAuthorized } = useAuthorizationStore()

	useEffect(() => {
		if (isAuthorized()) {
			getPresets()
				.then(setPresets)
				.catch(() => void 0)
			fetchUserDecorations()
				.then(() => setLoading(false))
				.catch(() => setLoading(null))
			setLoading(true)
		} else {
			clearUserDecorations()
			setLoading(false)
		}
	}, [isAuthorized])

	const navigation = ReactNavigationNative.useNavigation()
	const styles = useStyles()
	const [Parser] = lookupModule(withProps<Parser>('parse', 'parseToAST'))

	const isDisabled = !isAuthorized() || loading === null

	const personalDecorations = decorations.filter(
		d => d.presetId === null || d.presetId === undefined,
	)
	const hasPendingDecoration = decorations.some(d => d.reviewed === false)
	const decorPreset =
		presets && selectedDecoration
			? presets.find(p => p.id === selectedDecoration.presetId)
			: null

	const loadingTrailing = loading ? (
		<ActivityIndicator size="small" />
	) : loading === null ? (
		<TableRow.Icon source={getAssetIdByName('WarningIcon')} variant="danger" />
	) : undefined

	return (
		<View style={{ gap: 24 }}>
			<AvatarDecorationPreviews
				pendingAvatarDecoration={
					selectedDecoration ? discordifyDecoration(selectedDecoration) : null
				}
			/>

			{selectedDecoration && (
				<View style={styles.selectedMetaContainer}>
					<Text variant="heading-md/semibold" color="text-default">
						{selectedDecoration.alt}
					</Text>
					{decorPreset && (
						<Text variant="eyebrow" color="text-muted">
							Part of the {decorPreset.name} Preset
						</Text>
					)}
					<Text variant={'body-md/normal' as any} color="text-default">
						{'Created by '}
						<Text
							color="text-link"
							onPress={() => {
								const authorId = selectedDecoration.authorId
								if (!authorId) return
								const [showUserProfile] = lookupModule(
									withName<ShowUserProfileActionSheet>(
										'showUserProfileActionSheet',
									),
								)
								showUserProfile?.({ userId: authorId })
							}}
						>
							{Parser
								? Parser.parse(`<@${selectedDecoration.authorId}>`, true)
								: `@${selectedDecoration.authorId}`}
						</Text>
					</Text>
				</View>
			)}

			{personalDecorations.length > 0 && (
				<TableRowGroup title="Your Decorations">
					{personalDecorations.map(decoration => {
						const isSelected = selectedDecoration?.hash === decoration.hash
						return (
							<TableRow
								key={decoration.hash}
								label={decoration.alt ?? 'Decoration'}
								icon={
									<TableRow.Icon source={getAssetIdByName('ReactionIcon')} />
								}
								disabled={isDisabled}
								onPress={() =>
									void selectDecoration(isSelected ? null : decoration)
								}
								arrow={!isSelected}
								trailing={
									isSelected ? (
										<Text variant={'body-sm/normal' as any} color="text-muted">
											Active
										</Text>
									) : undefined
								}
							/>
						)
					})}
				</TableRowGroup>
			)}

			<TableRowGroup title="Decoration Actions">
				<TableRow
					label="Remove Decoration"
					subLabel={
						selectedDecoration
							? `Currently using: ${selectedDecoration.alt}`
							: 'No decoration selected'
					}
					icon={<TableRow.Icon source={getAssetIdByName('img_none')} />}
					disabled={isDisabled || !selectedDecoration}
					onPress={() => selectDecoration(null)}
				/>

				<TableRow
					label="Browse Presets"
					subLabel={
						selectedDecoration?.presetId
							? `Current preset: ${decorPreset?.name ?? 'Unknown'}`
							: 'Explore decoration presets'
					}
					icon={<TableRow.Icon source={getAssetIdByName('ReactionIcon')} />}
					disabled={isDisabled}
					trailing={loadingTrailing}
					arrow={!loading && loading !== null}
					onPress={() => navigation.navigate(RouteNames.Presets)}
				/>

				<TableRow
					label={
						hasPendingDecoration
							? 'Decoration Pending Review'
							: 'Submit New Decoration'
					}
					subLabel={
						hasPendingDecoration
							? "Your submission is awaiting approval. You cannot submit another until it's reviewed."
							: 'Submit your own custom decoration for review'
					}
					icon={
						<TableRow.Icon
							source={getAssetIdByName(
								hasPendingDecoration ? 'WarningIcon' : 'PlusLargeIcon',
							)}
							variant={hasPendingDecoration ? 'danger' : undefined}
						/>
					}
					disabled={isDisabled || hasPendingDecoration}
					arrow={!hasPendingDecoration}
					onPress={() => navigation.navigate(RouteNames.CreateDecoration)}
				/>
			</TableRowGroup>
		</View>
	)
}
