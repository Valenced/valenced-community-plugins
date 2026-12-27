import type { ComponentType, ReactNode } from 'react'

export interface MutualGroupDM {
	id: string
	name: string
	iconUrl: string | null
	memberCount: number
	memberNames: string
}

export interface RawRecipientLike {
	id?: string
	username?: string
	global_name?: string | null
	globalName?: string | null
}

export interface ChannelLike {
	id?: string
	type?: number
	name?: string | null
	icon?: string | null
	recipients?: string[]
	rawRecipients?: RawRecipientLike[]
}

export interface ChannelStoreLike {
	getSortedPrivateChannels: () => ChannelLike[]
}

export interface UserLike {
	id?: string
	username?: string
	globalName?: string | null
}

export interface UserStoreLike {
	getCurrentUser: () => UserLike | undefined
	getUser: (id: string) => UserLike | undefined
}

export interface RelationshipStoreLike {
	getNickname: (id: string) => string | null | undefined
}

export interface ChannelSelectModule {
	selectPrivateChannel: (channelId: string) => void
}

export interface NavigationModule {
	transitionTo: (path: string) => void
}

export interface StackedActionSheetProps {
	title?: string
	scrollable?: boolean
	children?: ReactNode
}

export interface StackedActionSheetModule {
	default?: ComponentType<StackedActionSheetProps>
	UserProfileStackedActionSheetList?: unknown
}

export interface MutualsHeaderProps {
	user?: UserLike
	guildId?: string | null
}

export interface MutualsSheetProps {
	user?: UserLike
	section?: string
	guildId?: string | null
}

export interface SegmentedItem {
	id: string
	label: string
	page?: ReactNode
	count?: number
	icon?: ReactNode
}

export interface SegmentedControlArgs {
	items: SegmentedItem[]
	pageWidth: number
	defaultIndex?: number
	[key: string]: unknown
}

export interface SegmentedControlModule {
	useSegmentedControlState: (opts: SegmentedControlArgs) => unknown
}

export interface DefaultFnModule<A extends unknown[], R> {
	default: (...args: A) => R
}
