import { Design } from '@valenced/discord/design'
import { ReactNavigationNative } from '@valenced/externals/react-navigation'
import { FlashList as Shopify } from '@valenced/externals/shopify'
import { proxify } from '@valenced/utils/proxy'
import { useCurrentUserDecorationsStore } from '../../lib/stores/CurrentUserDecorationsStore'
import DecorationCard from './DecorationCard'
import type { Preset as PresetData } from '../../lib/api'

const { Stack, Text } = Design

const useStyles = proxify(() =>
	Design.createStyles({
		header: {
			paddingHorizontal: 16,
			paddingTop: 8,
		},
		decorations: {
			paddingHorizontal: 16,
		},
	}),
)

export default function Preset({ preset }: { preset: PresetData }) {
	const select = useCurrentUserDecorationsStore(state => state.select)
	const navigation = ReactNavigationNative.useNavigation()
	const styles = useStyles()

	return (
		<Stack spacing={8}>
			<Stack spacing={2} style={styles.header}>
				<Text variant="heading-md/semibold" color="text-strong">
					{preset.name}
				</Text>
				{preset.description && (
					<Text variant="body-sm/medium" color="text-muted">
						{preset.description}
					</Text>
				)}
			</Stack>

			<Shopify.FlashList
				horizontal
				showsHorizontalScrollIndicator={false}
				data={preset.decorations}
				keyExtractor={item => item.hash}
				renderItem={({ item }) => (
					<DecorationCard
						decoration={item}
						onPress={() => {
							void select(item)
							navigation.goBack()
						}}
					/>
				)}
				ItemSeparatorComponent={() => <Stack style={{ width: 8 }} />}
				snapToInterval={80}
				decelerationRate="fast"
				contentContainerStyle={styles.decorations}
			/>
		</Stack>
	)
}
