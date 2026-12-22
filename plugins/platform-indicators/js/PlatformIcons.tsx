import { Tokens } from '@valenced/discord/common/tokens'
import { Stores } from '@valenced/discord/flux'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { useSyncExternalStore } from 'react'
import { View } from 'react-native'
import type { DiscordModules } from '@valenced/discord/types'

type PresenceStore = DiscordModules.Flux.Store<{
	getClientStatus(userId: string): Record<string, string> | undefined
}>

const Platforms: Record<string, { icon: string; label: string }> = {
	desktop: { icon: 'ScreenIcon', label: 'Desktop' },
	mobile: { icon: 'MobilePhoneIcon', label: 'Mobile' },
	web: { icon: 'GlobeEarthIcon', label: 'Web' },
	embedded: { icon: 'GameControllerIcon', label: 'Console' },
	vr: { icon: 'VrHeadsetIcon', label: 'VR' },
}

const StatusColors: Record<string, string> = {
	online: 'ICON_STATUS_ONLINE',
	streaming: 'ICON_STATUS_ONLINE',
	idle: 'ICON_STATUS_IDLE',
	dnd: 'ICON_STATUS_DND',
}

function subscribe(onChange: () => void) {
	const { PresenceStore } = Stores
	PresenceStore.addChangeListener(onChange)
	return () => PresenceStore.removeChangeListener(onChange)
}

// A string, so rows only render again when their own user's platforms change
function getPlatforms(userId: string) {
	const statuses = (Stores.PresenceStore as PresenceStore).getClientStatus(
		userId,
	)
	if (!statuses) return ''

	return Object.keys(Platforms)
		.filter(platform => StatusColors[statuses[platform]])
		.map(platform => `${platform}:${statuses[platform]}`)
		.join()
}

export default function PlatformIcons({ userId }: { userId: string }) {
	const platforms = useSyncExternalStore(subscribe, () => getPlatforms(userId))
	if (!platforms) return null

	const active = platforms.split(',').map(entry => entry.split(':'))

	return (
		<View
			accessible
			accessibilityLabel={active
				.map(([platform]) => Platforms[platform].label)
				.join(', ')}
			style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}
		>
			{active.map(([platform, status]) => {
				const Icon = lookupGeneratedIconComponent(Platforms[platform].icon)
				return (
					Icon && (
						<Icon
							key={platform}
							size="xxs"
							color={Tokens.default.colors[StatusColors[status]]}
						/>
					)
				)
			})}
		</View>
	)
}
