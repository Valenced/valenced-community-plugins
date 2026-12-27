import { getAssetIdByName } from '@valenced/assets'
import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { FlashList as Shopify } from '@valenced/externals/shopify'
import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { proxify } from '@valenced/utils/proxy'
import { Image, Pressable, StyleSheet, View } from 'react-native'
import { getMutualGroupDMs, openGroupDM } from '../groups'
import type { MutualGroupDM, StackedActionSheetModule } from '../types'

const { Text } = Design

const useStyles = proxify(() =>
	Design.createStyles({
		listContent: {
			paddingHorizontal: 16,
			paddingTop: 8,
			paddingBottom: 28,
		},
		row: {
			flexDirection: 'row',
			alignItems: 'center',
			paddingVertical: 10,
			gap: 12,
		},
		rowPressed: {
			opacity: 0.65,
		},
		icon: {
			width: 40,
			height: 40,
			borderRadius: 20,
		},
		fallbackIconWrap: {
			width: 40,
			height: 40,
			borderRadius: 20,
			alignItems: 'center',
			justifyContent: 'center',
			backgroundColor: Tokens.default.colors.BACKGROUND_SECONDARY,
		},
		fallbackGlyph: {
			width: 20,
			height: 20,
			tintColor: Tokens.default.colors.TEXT_MUTED,
		},
		textCol: {
			flex: 1,
			gap: 2,
		},
		divider: {
			height: StyleSheet.hairlineWidth,
			marginLeft: 52,
			backgroundColor: Tokens.default.colors.BORDER_SUBTLE,
		},
		emptyWrap: {
			paddingVertical: 32,
			paddingHorizontal: 16,
			alignItems: 'center',
		},
	}),
)

export function MutualGroupsList({ groups }: { groups: MutualGroupDM[] }) {
	const styles = useStyles()
	const fallbackGlyphId =
		getAssetIdByName('GroupIcon') ?? getAssetIdByName('ChatIcon')

	if (groups.length === 0) {
		return (
			<View style={styles.emptyWrap}>
				<Text variant="body-sm/normal" color="text-muted">
					No mutual Group DMs.
				</Text>
			</View>
		)
	}

	return (
		<Shopify.FlashList
			data={groups}
			keyExtractor={item => item.id}
			maintainVisibleContentPosition={{ disabled: true }}
			contentContainerStyle={styles.listContent}
			showsVerticalScrollIndicator={false}
			ItemSeparatorComponent={() => <View style={styles.divider} />}
			renderItem={({ item }) => (
				<Pressable
					accessibilityRole="button"
					onPress={() => openGroupDM(item.id)}
					style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
				>
					{item.iconUrl ? (
						<Image source={{ uri: item.iconUrl }} style={styles.icon} />
					) : (
						<View style={styles.fallbackIconWrap}>
							{fallbackGlyphId != null && (
								<Image source={fallbackGlyphId} style={styles.fallbackGlyph} />
							)}
						</View>
					)}
					<View style={styles.textCol}>
						<Text variant="body-md/semibold" color="text-default" lineClamp={1}>
							{item.name}
						</Text>
						<Text variant="body-xs/normal" color="text-muted" lineClamp={1}>
							{`${item.memberCount} ${item.memberCount === 1 ? 'Member' : 'Members'}`}
						</Text>
					</View>
				</Pressable>
			)}
		/>
	)
}

export function MutualGroupsOnlySheet({ user }: { user?: { id?: string } }) {
	const groups = getMutualGroupDMs(user?.id)
	const [sheetMod] = lookupModule(
		withProps<StackedActionSheetModule>('UserProfileStackedActionSheetList'),
		{ returnNamespace: true },
	)
	const StackedSheet = sheetMod?.default

	const content = <MutualGroupsList groups={groups} />

	if (typeof StackedSheet === 'function') {
		return (
			<StackedSheet title="Mutual Groups" scrollable>
				{content}
			</StackedSheet>
		)
	}

	return content
}
