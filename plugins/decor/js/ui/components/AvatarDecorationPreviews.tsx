import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { Stores } from '@valenced/discord/flux'
import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { proxify } from '@valenced/utils/proxy'
import { Image, View } from 'react-native'
import { CDN_URL } from '../../lib/constants'
import { useCurrentUserDecorationsStore } from '../../lib/stores/CurrentUserDecorationsStore'
import discordifyDecoration from '../../lib/utils/discordifyDecoration'
import type { DiscordModules } from '@valenced/discord/types'
import type { ComponentType } from 'react'

const useStyles = proxify(() =>
	Design.createStyles({
		avatarContainer: {
			justifyContent: 'center',
			alignItems: 'center',
			backgroundColor: Tokens.default.colors.BACKGROUND_FLOATING,
			width: 208,
			height: 208,
			borderRadius: 4,
		},
		container: {
			flexDirection: 'row',
			width: '100%',
			justifyContent: 'center',
			alignItems: 'center',
			paddingHorizontal: 16,
			paddingTop: 16,
		},
	}),
)

export default function AvatarDecorationPreviews({
	pendingAvatarDecoration,
}: any) {
	const styles = useStyles()
	const selectedDecoration = useCurrentUserDecorationsStore(
		s => s.selectedDecoration,
	)

	const [AvatarModule] = lookupModule(
		withProps<{
			default: ComponentType<any>
			AvatarSizes: unknown
			getStatusSize: unknown
		}>('default', 'AvatarSizes', 'getStatusSize'),
	)
	const Avatar = AvatarModule?.default
	const user = (
		Stores.UserStore as DiscordModules.Flux.Store<{
			getCurrentUser(): object | undefined
		}>
	).getCurrentUser()

	const decoration =
		pendingAvatarDecoration ??
		(selectedDecoration ? discordifyDecoration(selectedDecoration) : null)

	return (
		<View style={styles.container}>
			<View style={styles.avatarContainer}>
				{Avatar && (
					<Avatar
						user={user}
						size="large"
						style={{ transform: [{ scale: 3 }] }}
					/>
				)}
				{decoration && (
					<Image
						source={{
							uri: /^(file|content|ph):\/\//.test(decoration.asset)
								? decoration.asset
								: `${CDN_URL}/${decoration.asset}.png`,
						}}
						style={{ position: 'absolute', width: 180, height: 180 }}
					/>
				)}
			</View>
		</View>
	)
}
