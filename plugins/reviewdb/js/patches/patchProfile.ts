import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { instead } from '@valenced/patcher'
import { createElement } from 'react'
import ReviewSection from '../components/ReviewSection'
import { findProfileSections, findUserId } from '../lib/utils'
import type { PluginCleanupApi } from '@valenced/plugins/types'

const UserProfileContentPath =
	'modules/user_profile/native/UserProfileContent.tsx'

function patchProfileTree(args: any[], tree: any) {
	let userId = args[0]?.userId ?? args[0]?.user?.id
	if (!userId) userId = findUserId(tree)

	const sections = findProfileSections(tree)
	if (
		userId &&
		sections &&
		!sections.some(child => child?.type === ReviewSection)
	) {
		sections.push(createElement(ReviewSection, { userId }))
	}

	return tree
}

export default function patchProfile(cleanup: PluginCleanupApi) {
	getModuleWithImportedPath<any>(UserProfileContentPath, module => {
		const component = module?.default ?? module
		if (!component) return

		if (typeof component === 'function') {
			cleanup(
				instead(module, 'default', (args, original) =>
					patchProfileTree(args, (original as any)(...args)),
				),
			)
		} else if (typeof component.type === 'function') {
			cleanup(
				instead(component, 'type', (args, original) =>
					patchProfileTree(args, (original as any)(...args)),
				),
			)
		}
	})
}
