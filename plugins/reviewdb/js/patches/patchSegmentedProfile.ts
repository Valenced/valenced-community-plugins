import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { after } from '@valenced/patcher'
import { createElement } from 'react'
import ReviewSection from '../components/ReviewSection'
import { findProfileSections, findUserId } from '../lib/utils'
import type { PluginCleanupApi } from '@valenced/plugins/types'

const SegmentedControlPagesPath =
	'design/components/SegmentedControl/native/SegmentedControlPages.native.tsx'

function patchSegmentedTree(tree: any) {
	const pageTree =
		tree?.props?.children?.[0]?.props?.item?.page?.props?.children
	const sections = findProfileSections(pageTree) ?? findProfileSections(tree)
	const userId =
		sections?.[sections.length - 1]?.props?.userId ?? findUserId(tree)

	if (
		userId &&
		sections &&
		!sections.some(child => child?.type === ReviewSection)
	) {
		sections.push(createElement(ReviewSection, { userId }))
	}

	return tree
}

export default function patchSegmentedProfile(cleanup: PluginCleanupApi) {
	getModuleWithImportedPath<any>(SegmentedControlPagesPath, module => {
		const key =
			module?.SegmentedControlPages !== undefined
				? 'SegmentedControlPages'
				: 'default'
		const component = module?.[key]
		if (!component) return

		if (typeof component === 'function') {
			cleanup(after(module, key, patchSegmentedTree))
		} else if (typeof component.type === 'function') {
			cleanup(after(component, 'type', patchSegmentedTree))
		}
	})
}
