import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'

// Discord's theme manager
export const AppearanceManager = lookupModule(withProps('updateTheme'))
// form dividers
export const FormDivider = lookupModule(withProps('DIVIDER_COLORS'))
// Discord's token reference
export const tokenRef = lookupModule(withProps('SemanticColor'))
// Discord's colour tokens
export const tokens = lookupModule(withProps('unsafe_rawColors', 'colors'))

export const useToken = (color: string, theme?: string): string => {
	const [{ useToken: fn } = {} as any] = lookupModule(
		withProps<{ useToken(color: string, theme?: string): string }>('useToken'),
	) as [{ useToken(color: string, theme?: string): string }, number]
	return fn(color, theme)
}
