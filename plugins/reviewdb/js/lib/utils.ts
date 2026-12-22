import { getAssetIdByName } from '@valenced/assets'
import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { Stores } from '@valenced/discord/flux'
import { lookupModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { lookupModule } from '@valenced/modules/finders'
import { withName, withProps } from '@valenced/modules/finders/filters'
import { findInTree } from '@valenced/utils/tree'
import type { DiscordModules } from '@valenced/discord/types'
import type { APIResponse, Review } from '../def'

export const findAssetId = (name: string) => getAssetIdByName(name)

interface ThemeContext {
	theme?: string
	primaryColor?: string
}

export function useThemeContext(): ThemeContext {
	const hook = (
		Design as unknown as {
			useThemeContext?: () => ThemeContext
		}
	).useThemeContext
	return hook?.() ?? { theme: 'dark' }
}

export function useThemedColor(key: string): string | undefined {
	const { theme = 'dark' } = useThemeContext()
	if (key === 'TEXT_NORMAL') key = 'TEXT_DEFAULT'

	const tokens = Tokens as any
	const semantic =
		tokens?.default?.colors?.[key] ?? tokens?.SemanticColor?.[key]
	if (!semantic) return undefined

	const resolver =
		tokens?.default?.meta?.resolveSemanticColor ??
		tokens?.default?.internal?.resolveSemanticColor
	return resolver?.(theme, semantic)
}

export function getFont(name: string): string | undefined {
	const [constants] = lookupModule(withProps<any>('Fonts', 'Permissions'))
	return constants?.Fonts?.[name]
}

export const admins: string[] = []

export const getCurrentUser = () =>
	(
		Stores.UserStore as DiscordModules.Flux.Store<{
			getCurrentUser(): { id: string } | undefined
		}>
	).getCurrentUser()

export const canModifyReview = (review: Review, profileOwnerId: string) => {
	const currentUserId = getCurrentUser()?.id
	return (
		review.sender.discordID === currentUserId ||
		profileOwnerId === currentUserId ||
		(currentUserId !== undefined && admins.includes(currentUserId))
	)
}

export async function jsonFetch<T = APIResponse>(
	input: RequestInfo | URL,
	options?: RequestInit,
): Promise<T> {
	const req = await fetch(input, {
		headers: {
			'content-type': 'application/json',
			accept: 'application/json',
		},
		...options,
	})

	const json = await req.json()
	if (json.success === false) throw new Error(json.message)

	return json
}

export function componentName(type: any): string | undefined {
	if (typeof type === 'string') return type
	return (
		type?.displayName ??
		type?.name ??
		type?.type?.displayName ??
		type?.type?.name
	)
}

const ProfileCardNames = new Set([
	'UserProfileBio',
	'UserProfileAboutMeCard',
	'SimplifiedUserProfileAboutMeCard',
])

export function findProfileSections(tree: any): any[] | undefined {
	const node = findInTree(
		tree,
		n =>
			Array.isArray(n?.props?.children) &&
			n.props.children.some((child: any) =>
				ProfileCardNames.has(componentName(child?.type) ?? ''),
			),
		{ walkable: new Set(['props', 'children', 'child', 'sibling']) },
	) as any
	return node?.props?.children
}

export function findUserId(tree: any): string | undefined {
	const node = findInTree(
		tree,
		n =>
			typeof n?.props?.userId === 'string' ||
			typeof n?.props?.user?.id === 'string',
		{ walkable: new Set(['props', 'children', 'child', 'sibling']) },
	) as any
	return node?.props?.userId ?? node?.props?.user?.id
}

type ShowUserProfileActionSheet = (opts: { userId: string }) => void
let showUserProfileActionSheet: ShowUserProfileActionSheet | undefined

export function openUserProfile(userId: string) {
	if (!showUserProfileActionSheet) {
		const [module] = lookupModuleWithImportedPath<any>(
			'modules/user_profile/native/showUserProfileActionSheet.tsx',
		)
		const fn = module?.default ?? module
		if (typeof fn === 'function') showUserProfileActionSheet = fn
		else {
			;[showUserProfileActionSheet] = lookupModule(
				withName<ShowUserProfileActionSheet>('showUserProfileActionSheet'),
			)
		}
	}

	showUserProfileActionSheet?.({ userId })
}
