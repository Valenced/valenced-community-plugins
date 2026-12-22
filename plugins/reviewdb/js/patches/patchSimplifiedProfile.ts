import { getModules } from '@valenced/modules/finders'
import { createFilterGenerator } from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import { createElement } from 'react'
import ReviewSection from '../components/ReviewSection'
import { findProfileSections, findUserId } from '../lib/utils'
import type { PluginCleanupApi } from '@valenced/plugins/types'

function patchSimplifiedTree(args: any[], tree: any) {
	const userId = args[0]?.user?.id ?? args[0]?.userId ?? findUserId(tree)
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

export default function patchSimplifiedProfile(cleanup: PluginCleanupApi) {
	const withTypeName = createFilterGenerator<[name: string]>(
		([name], _, exports) =>
			exports?.type?.name === name || exports?.type?.displayName === name,
		([name]) => `reviewdb.typeName(${name})`,
	)

	cleanup(
		getModules(
			withTypeName('SimplifiedUserProfileContent'),
			module => {
				const component = module?.default ?? module
				if (!component) return

				if (typeof component === 'function') {
					cleanup(
						instead(module, 'default', (args, original) =>
							patchSimplifiedTree(args, (original as any)(...args)),
						),
					)
				} else if (typeof component.type === 'function') {
					cleanup(
						instead(component, 'type', (args, original) =>
							patchSimplifiedTree(args, (original as any)(...args)),
						),
					)
				}
			},
			{ returnNamespace: true },
		),
	)
}
