import { getModules } from '@valenced/modules/finders'
import { withName } from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import { revealLinks } from './links'

interface RowManager {
	prototype: {
		generate(row: {
			message?: { content?: string }
		}): Parameters<typeof revealLinks>[0]
	}
}

export default plugin({
	start({ cleanup }) {
		cleanup(
			getModules(withName<RowManager>('RowManager'), ({ prototype }) => {
				cleanup(
					instead(prototype, 'generate', function (args, original) {
						return revealLinks(
							Reflect.apply(original, this, args),
							args[0]?.message?.content,
						)
					}),
				)
			}),
		)
	},
})
