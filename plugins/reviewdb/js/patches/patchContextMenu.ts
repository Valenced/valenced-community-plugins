import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { before } from '@valenced/patcher'
import { openReviewActionSheet } from '../components/ReviewActionSheet'
import type { PluginCleanupApi } from '@valenced/plugins/types'

const ContextMenuPopoutPath =
	'design/components/ContextMenu/native/ContextMenuPopout.native.tsx'

function patchMenu(args: any[]) {
	const userId = args[0]?.menu?.key
	if (
		userId !== undefined &&
		args[0]?.menu?.items?.length === 3 &&
		userId?.length >= 17
	) {
		args[0].menu.items.push({
			label: 'Reviews',
			action: () => openReviewActionSheet(userId),
		})
	}

	return args
}

export default function patchContextMenu(cleanup: PluginCleanupApi) {
	getModuleWithImportedPath<any>(ContextMenuPopoutPath, module => {
		const key =
			module?.ContextMenuPopout !== undefined ? 'ContextMenuPopout' : 'default'
		const component = module?.[key]
		if (!component) return

		if (typeof component === 'function') {
			cleanup(before(module, key, patchMenu))
		} else if (typeof component.type === 'function') {
			cleanup(before(component, 'type', patchMenu))
		}
	})
}
