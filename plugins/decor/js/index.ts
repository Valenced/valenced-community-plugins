import { withStoreName } from '@valenced/discord/flux'
import {
	onSettingsModulesLoaded,
	refreshSettings,
	registerSettingsItems,
} from '@valenced/discord/modules/settings'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { after, instead } from '@valenced/patcher'
import { ReactNative } from '@valenced/react'
import { CDN_URL, RAW_SKU_ID, RouteNames, SKU_ID } from './lib/constants'
import {
	hydrateAuthorizationStore,
	unsubscribe,
} from './lib/stores/AuthorizationStore'
import {
	subscriptions as CurrentUserDecorationsStoreSubscriptions,
	useCurrentUserDecorationsStore,
} from './lib/stores/CurrentUserDecorationsStore'
import {
	subscriptions as UserDecorationsStoreSubscriptions,
	useUsersDecorationsStore,
} from './lib/stores/UsersDecorationsStore'
import CreateDecoration from './ui/pages/CreateDecoration'
import Presets from './ui/pages/Presets'
import Settings from './ui/pages/Settings'
import type { AuthorizationStorage } from './lib/stores/AuthorizationStore'

interface User {
	id: string
	avatarDecoration?: { asset: string; skuId: string } | null
	avatarDecorationData?: { asset: string; skuId: string } | null
}

interface UserStore {
	getCurrentUser(): User | undefined
	getUser(id: string): User | undefined
}

interface ImageResolver {
	getAvatarDecorationURL(options: {
		avatarDecoration?: { asset: string; skuId: string } | null
		canAnimate?: boolean
	}): string
	default: unknown
}

interface AvatarDecorationUtils {
	isAnimatedAvatarDecoration(
		avatarDecoration?: { asset?: string | null } | null,
	): boolean
}

export default plugin<{ jsonStorage: AuthorizationStorage }>({
	jsonStorage: {
		file: 'decor_auth.json',
		load: true,
		default: { tokens: {} },
	},

	start({ cleanup, jsonStorage }) {
		void hydrateAuthorizationStore(jsonStorage)

		cleanup(
			unsubscribe,
			...UserDecorationsStoreSubscriptions,
			...CurrentUserDecorationsStoreSubscriptions,
			() => {
				useUsersDecorationsStore.getState().clear()
				useCurrentUserDecorationsStore.getState().clear()
			},
		)

		cleanup(
			onSettingsModulesLoaded(() => {
				cleanup(
					registerSettingsItems({
						decorPresets: {
							parent: null,
							type: 'route',
							useTitle: () => 'Presets',
							unsearchable: true,
							screen: {
								route: RouteNames.Presets,
								getComponent: () => Presets,
							},
						},
						decorCreateDecoration: {
							parent: null,
							type: 'route',
							useTitle: () => 'Create Decoration',
							unsearchable: true,
							screen: {
								route: RouteNames.CreateDecoration,
								getComponent: () => CreateDecoration,
							},
						},
					}),
					refreshSettings,
				)
				refreshSettings()
			}),
		)

		cleanup(
			getModules(
				withStoreName<UserStore>('UserStore'),
				UserStore => {
					cleanup(
						after(UserStore, 'getUser', user => {
							const store = useUsersDecorationsStore.getState()
							if (user && store.has(user.id)) {
								const decoration = store.get(user.id)

								if (decoration && user.avatarDecoration?.skuId !== SKU_ID) {
									user.avatarDecoration = {
										asset: decoration,
										skuId: SKU_ID,
									}
								} else if (
									!decoration &&
									user.avatarDecoration &&
									user.avatarDecoration?.skuId === SKU_ID
								) {
									user.avatarDecoration = null
								}

								user.avatarDecorationData = user.avatarDecoration
							}

							return user
						}),
					)
				},
				{ max: 1 },
			),
		)

		cleanup(
			getModules(
				withProps<ImageResolver>('getAvatarDecorationURL', 'default'),
				ImageResolver => {
					cleanup(
						instead(ImageResolver, 'getAvatarDecorationURL', (args, orig) => {
							const [{ avatarDecoration, canAnimate }] = args
							if (avatarDecoration?.skuId === SKU_ID) {
								const parts = avatarDecoration.asset.split('_')
								if (!canAnimate && parts[0] === 'a') parts.shift()
								return `${CDN_URL}/${parts.join('_')}.png`
							}
							if (avatarDecoration?.skuId === RAW_SKU_ID) {
								return avatarDecoration.asset
							}
							return orig(...args)
						}),
					)
				},
				{ max: 1 },
			),
		)

		cleanup(
			getModules(
				withProps<AvatarDecorationUtils>('isAnimatedAvatarDecoration'),
				AvatarDecorationUtils => {
					cleanup(
						instead(
							AvatarDecorationUtils,
							'isAnimatedAvatarDecoration',
							(args, orig) => {
								const [avatarDecoration] = args
								if (
									ReactNative.Platform.OS === 'ios' &&
									avatarDecoration?.asset?.startsWith('file://')
								)
									return true
								return orig(...args)
							},
						),
					)
				},
				{ max: 1 },
			),
		)
	},

	SettingsComponent: Settings,
})
