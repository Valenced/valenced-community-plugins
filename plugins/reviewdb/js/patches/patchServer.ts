import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { instead } from '@valenced/patcher'
import { createElement } from 'react'
import ReviewCard from '../components/ReviewCard'
import type { PluginCleanupApi } from '@valenced/plugins/types'

const GuildActionSheetProgressPath =
	'modules/guild_action_sheet/native/components/GuildActionSheetProgress.tsx'

export default function patchServer(cleanup: PluginCleanupApi) {
	getModuleWithImportedPath<any>(GuildActionSheetProgressPath, module => {
		cleanup(
			instead(module, 'default', args => {
				const guildId = args[0]?.guild?.id ?? args[0]?.guildId
				return createElement(ReviewCard, { userId: guildId })
			}),
		)
	})
}
