import { Stores } from '@valenced/discord/flux'
import { getModules } from '@valenced/modules/finders'
import {
	createFilterGenerator,
	FilterScopes,
	withProps,
} from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import { cloneElement, isValidElement } from 'react'
import { View } from 'react-native'
import PlatformIcons from './PlatformIcons'
import SettingsComponent from './settings'
import { DefaultSettings } from './shared'
import type { DiscordModules } from '@valenced/discord/types'
import type { Filter, FilterGenerator } from '@valenced/modules/finders/filters'
import type { ReactNode } from 'react'
import type { Settings } from './shared'

const DMChannelType = 1

interface Channel {
	type: number
	recipients?: string[]
}

type ChannelStore = DiscordModules.Flux.Store<{
	getChannel(channelId?: string): Channel | undefined
}>

interface Props {
	user?: { id: string }
	/** Only in the DM list */
	channel?: Channel
	/** Only in the DM header */
	channelId?: string
}

type UserNameComponent = (props: Props) => ReactNode

interface NodeProps {
	children?: ReactNode
	label?: ReactNode
	user?: { id: string }
	userId?: string
}

const withIcons = (node: ReactNode, userId: string, key?: string | null) => (
	<View
		key={key}
		style={{
			flexDirection: 'row',
			alignItems: 'center',
			gap: 4,
			flexShrink: 1,
		}}
	>
		<View style={{ flexShrink: 1 }}>{node}</View>
		<PlatformIcons userId={userId} />
	</View>
)

/** Adds the icons to the first element `isName` matches, copying only its parents. */
function addToName(
	node: ReactNode,
	userId: string,
	isName: (props: NodeProps) => boolean,
): ReactNode {
	if (Array.isArray(node)) {
		for (const [index, child] of node.entries()) {
			const patched = addToName(child, userId, isName)
			if (patched !== child) return node.with(index, patched)
		}
		return node
	}

	if (!isValidElement<NodeProps>(node)) return node
	if (isName(node.props)) return withIcons(node, userId, node.key)

	const { children } = node.props
	const patched = addToName(children, userId, isName)
	return patched === children ? node : cloneElement(node, {}, patched)
}

type WithMemoizedName = FilterGenerator<
	(name: string) => Filter<{
		Result: { type: UserNameComponent }
		Scopes: [typeof FilterScopes.Initialized]
	}>
>

const withMemoizedName = createFilterGenerator(
	([name], _, exports) =>
		typeof exports?.type === 'function' && exports.type.name === name,
	([name]) => `hawkff.memoizedName(${name})`,
	FilterScopes.Initialized,
) as WithMemoizedName

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: { load: true, default: DefaultSettings },
	start({ cleanup, jsonStorage: storage }) {
		const shownIn = (place: keyof Settings) =>
			storage.cache?.[place] ?? DefaultSettings[place]

		cleanup(
			getModules(
				// UserProfilePrimaryInfo.tsx, which doesn't use its exported DisplayName
				withProps<{
					DisplayName: UserNameComponent
					default: UserNameComponent
				}>('DisplayName'),
				module => {
					cleanup(
						instead(module, 'default', function (args, original) {
							const node = Reflect.apply(original, this, args)
							const id = args[0].user?.id
							if (!id || !shownIn('profiles')) return node

							return addToName(node, id, ({ user }) => user?.id === id)
						}),
					)
				},
			),
			getModules(withMemoizedName('UserRow'), UserRow => {
				cleanup(
					instead(UserRow, 'type', function (args, original) {
						const node = Reflect.apply(original, this, args)
						const id = args[0].user?.id
						if (
							!id ||
							!shownIn('members') ||
							!isValidElement<NodeProps>(node) ||
							!isValidElement(node.props.label)
						)
							return node

						return cloneElement(node, {
							label: withIcons(node.props.label, id),
						})
					}),
				)
			}),
			...['MessagesItemChannelContent', 'PrivateChannelHeader'].map(name =>
				getModules(withMemoizedName(name), component => {
					cleanup(
						instead(component, 'type', function (args, original) {
							const node = Reflect.apply(original, this, args)
							const {
								channelId,
								channel = (Stores.ChannelStore as ChannelStore).getChannel(
									channelId,
								),
							} = args[0]
							const id = channel?.recipients?.[0]
							if (channel?.type !== DMChannelType || !id || !shownIn('dms'))
								return node

							return addToName(node, id, ({ userId }) => userId === id)
						}),
					)
				}),
			),
		)
	},
	SettingsComponent,
})
