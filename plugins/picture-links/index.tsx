import { ActionSheetActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { Clipboard } from '@valenced/externals/react-native-clipboard'
import { getModules } from '@valenced/modules/finders'
import { withName } from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import { Image, Pressable, useWindowDimensions } from 'react-native'
import { largeImage } from './image'
import type { ReactNode } from 'react'
import type { Picture } from './image'

interface Props {
	user?: {
		getAvatarURL?(guild?: string, size?: number, animate?: boolean): unknown
	}
	guildId?: string
	bannerSource?: { uri?: string }
	guild?: { getIconURL?(size: number): unknown }
	size?: string
}
type Render = (props: Props, ...args: unknown[]) => ReactNode
interface ImageProps {
	source: Picture
	title: string
}

function Viewer({ source, title }: ImageProps) {
	const { width, height } = useWindowDimensions()
	return (
		<Design.BottomSheet
			header={<Design.BottomSheetTitleHeader title={title} />}
		>
			<Design.Stack spacing={12}>
				<Image
					accessible
					accessibilityLabel={title}
					resizeMode="contain"
					source={typeof source === 'number' ? source : { uri: source }}
					style={{ width: '100%', height: Math.min(width, height * 0.65) }}
				/>
				{typeof source === 'string' && (
					<Design.Button
						text="Copy image link"
						variant="secondary"
						onPress={() => Clipboard.setString(source)}
					/>
				)}
			</Design.Stack>
		</Design.BottomSheet>
	)
}

export default plugin({
	start({ cleanup }) {
		let active = true
		const wrap = (title: string, lookup: (props: Props) => unknown) =>
			function (this: unknown, args: Parameters<Render>, original: Render) {
				const result = Reflect.apply(original, this, args)
				if (!result || !args[0]) return result
				let source: Picture | undefined
				try {
					source = largeImage(lookup(args[0]))
				} catch {
					return result
				}
				if (!source) return result
				const picture = { title, source }
				return (
					<Pressable
						accessibilityRole="button"
						accessibilityLabel={`View ${title.toLowerCase()}`}
						onPress={() => {
							if (active)
								ActionSheetActionCreators.openLazy(
									Promise.resolve({ default: Viewer }),
									'hawkff.picture-links',
									picture,
									'stack',
								)
						}}
					>
						{result}
					</Pressable>
				)
			}
		cleanup(
			() => {
				active = false
			},
			getModuleWithImportedPath<{ default: { render: Render } }>(
				'modules/profile_customization/native/HeaderAvatar.tsx',
				mod => {
					if (typeof mod.default?.render === 'function')
						cleanup(
							instead(
								mod.default,
								'render',
								wrap('Avatar', props =>
									props.user?.getAvatarURL?.(props.guildId, 2048, true),
								),
							),
						)
				},
			),
			getModules(
				withName<Render>('ProfileBanner'),
				mod => {
					if ('default' in mod && typeof mod.default === 'function')
						cleanup(
							instead(
								mod,
								'default',
								wrap('Profile banner', props => props.bannerSource?.uri),
							),
						)
				},
				{ returnNamespace: true },
			),
			getModules(
				withName<Render>('GuildIcon'),
				mod => {
					if (
						'default' in mod &&
						typeof mod.default === 'function' &&
						!mod.default.prototype?.render
					)
						cleanup(
							instead(
								mod,
								'default',
								wrap('Server icon', props =>
									props.size === 'XLARGE'
										? props.guild?.getIconURL?.(2048)
										: undefined,
								),
							),
						)
				},
				{ returnNamespace: true },
			),
		)
	},
})
