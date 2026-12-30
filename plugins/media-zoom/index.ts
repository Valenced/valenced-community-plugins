import { getModules } from '@valenced/modules/finders'
import { withName } from '@valenced/modules/finders/filters'
import { after } from '@valenced/patcher'

type Viewer = (...args: unknown[]) => { maximumZoomScale?: number } | null

export default plugin({
	start({ cleanup }) {
		cleanup(
			getModules(
				withName<Viewer>('getMediaViewerStateForScreen'),
				namespace => {
					const viewer = namespace as { default: Viewer }
					if (typeof viewer.default !== 'function') return
					cleanup(
						after(viewer, 'default', state => {
							if (!state || (state.maximumZoomScale ?? 0) >= 100) return state
							return { ...state, maximumZoomScale: 100 }
						}),
					)
				},
				{ returnNamespace: true },
			),
		)
	},
})
