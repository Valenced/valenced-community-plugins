import { Stores } from '@valenced/discord/flux'
import { RootNavigationRef } from '@valenced/discord/modules/main_tabs_v2'
import { getModules, lookupModule } from '@valenced/modules/finders'
import {
	createFilterGenerator,
	FilterScopes,
	withProps,
} from '@valenced/modules/finders/filters'
import { after } from '@valenced/patcher'
import {
	Children,
	cloneElement,
	isValidElement,
	useSyncExternalStore,
} from 'react'
import { Image, Pressable, StyleSheet } from 'react-native'
import type { DiscordModules } from '@valenced/discord/types'
import type { Filter, FilterGenerator } from '@valenced/modules/finders/filters'
import type { ReactNode } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'

type UserStore = DiscordModules.Flux.Store<{
	getCurrentUser():
		| {
				getAvatarURL?(
					guild: string | undefined,
					size: number,
				): string | number | null | undefined
		  }
		| undefined
}>
type Render = (...args: unknown[]) => ReactNode
// Discord 358.15 memoizes a plain function; older builds wrap it in forwardRef.
type Actions = { type: Render | { render: Render } }
interface Accounts {
	showYouAccountActionSheet(fromSettings: boolean, fromBar: boolean): void
}

const withActions = createFilterGenerator(
	(_, __, module) =>
		module?.type?.displayName === 'ChatInputActions' &&
		(typeof module.type === 'function' ||
			typeof module.type.render === 'function'),
	() => 'hawkff.chat-avatar.actions',
	FilterScopes.Initialized,
) as FilterGenerator<
	() => Filter<{ Result: Actions; Scopes: [typeof FilterScopes.Initialized] }>
>

const profile = () => RootNavigationRef.getRootNavigationRef()?.navigate('you')
function accounts() {
	const [switcher] = lookupModule(
		withProps<Accounts>('showYouAccountActionSheet'),
	)
	if (switcher) switcher.showYouAccountActionSheet(false, true)
	else profile()
}

function subscribe(update: () => void) {
	const store = Stores.UserStore
	store?.addChangeListener(update)
	return () => store?.removeChangeListener(update)
}

function Avatar() {
	const avatar = useSyncExternalStore(subscribe, () => {
		const users = Stores.UserStore as UserStore | undefined
		return users?.getCurrentUser()?.getAvatarURL?.(undefined, 64)
	})
	if (avatar == null || avatar === '') return null
	return (
		<Pressable
			onPress={profile}
			onLongPress={accounts}
			accessibilityLabel="My profile"
			accessibilityHint="Hold to switch accounts"
			accessibilityRole="button"
			style={{
				width: 44,
				height: 44,
				alignItems: 'center',
				justifyContent: 'center',
			}}
		>
			<Image
				style={{ height: 32, width: 32, borderRadius: 16 }}
				source={typeof avatar === 'number' ? avatar : { uri: avatar }}
			/>
		</Pressable>
	)
}

type Node = { children?: ReactNode; style?: StyleProp<ViewStyle> }

// Put the avatar inside the row that holds the attach button, so the composer keeps one line.
function intoRow(node: ReactNode, depth = 0): ReactNode | undefined {
	if (depth > 3 || !isValidElement<Node>(node)) return
	const { children, style } = node.props
	if (StyleSheet.flatten(style)?.flexDirection === 'row')
		return cloneElement(node, {
			children: [...Children.toArray(children), <Avatar key="avatar" />],
		})
	const only = Children.toArray(children)
	if (only.length !== 1) return
	const inner = intoRow(only[0], depth + 1)
	return inner && cloneElement(node, { children: inner })
}

export default plugin({
	start({ cleanup }) {
		cleanup(
			getModules(withActions(), actions => {
				const append = (result: ReactNode) =>
					result
						? (intoRow(result) ?? (
								<>
									{result}
									<Avatar />
								</>
							))
						: result
				const { type } = actions
				cleanup(
					typeof type === 'function'
						? after(actions as { type: Render }, 'type', append)
						: after(type, 'render', append),
				)
			}),
		)
	},
})
