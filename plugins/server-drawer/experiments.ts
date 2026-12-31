import { Stores } from '@valenced/discord/flux'
import type { DiscordModules } from '@valenced/discord/types'
import type { UnscopedPluginApi } from '@valenced/plugins/types'

interface EasyExperiments {
	overrideExperiment(id: string, bucket: number | null): void
}

type ApexExperimentStore = DiscordModules.Flux.Store<{
	getOverride(id: string): number | { bucket?: number } | null | undefined
}>

// Discord 358.15 uses the control group for the layout without Home or peek.
const drawer = '2025-10-mobile-home-drawer'

export function overrideHomeDrawer(api: UnscopedPluginApi) {
	const { experiments } = api as UnscopedPluginApi & {
		experiments?: EasyExperiments
	}
	if (typeof experiments?.overrideExperiment !== 'function') return

	// Preserve explicit user choices. When the store is unavailable, use the
	// local config patches instead of writing an override we cannot inspect.
	try {
		const store = Stores.ApexExperimentStore as ApexExperimentStore | undefined
		if (
			typeof store?.getOverride !== 'function' ||
			store.getOverride(drawer) != null
		)
			return

		experiments.overrideExperiment(drawer, 0)
		return () => {
			// A different treatment selected while running belongs to the user.
			const current = store.getOverride(drawer)
			if (
				current == null ||
				current === 0 ||
				(typeof current === 'object' && current.bucket === 0)
			)
				experiments.overrideExperiment(drawer, null)
		}
	} catch {
		// Optional integrations can be absent or incompatible on a newer client.
		return
	}
}
