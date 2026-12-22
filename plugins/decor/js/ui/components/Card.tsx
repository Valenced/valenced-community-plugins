import { Tokens } from '@valenced/discord/common/tokens'
import { Design } from '@valenced/discord/design'
import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { proxify } from '@valenced/utils/proxy'
import { Pressable } from 'react-native'
import type { ReactNode } from 'react'

const { Card } = Design

interface HapticsModule {
	triggerHapticFeedback(type: unknown): void
	HapticFeedbackTypes: Record<string, unknown>
}

const useStyles = proxify(() =>
	Design.createStyles({
		container: {
			width: 72,
			height: 72,
			padding: 0,
			borderRadius: 8,
			overflow: 'hidden',
		},
		selected: {
			borderWidth: 2,
			borderColor: Tokens.default.colors.TEXT_BRAND,
		},
		content: {
			flex: 1,
			justifyContent: 'center',
			alignItems: 'center',
		},
		pressed: {
			opacity: 0.7,
		},
		disabled: {
			opacity: 0.5,
		},
	}),
)

const hapticFeedbackWrapper = (
	fn: (...args: any[]) => void,
	...args: any[]
) => {
	const [haptics] = lookupModule(
		withProps<HapticsModule>('triggerHapticFeedback', 'HapticFeedbackTypes'),
	)
	if (haptics)
		haptics.triggerHapticFeedback(haptics.HapticFeedbackTypes.IMPACT_LIGHT)
	fn(...args)
}

export default function CardComponent({
	onPress = undefined,
	onLongPress = undefined,
	disabled = undefined,
	lookDisabled = undefined,
	selected = false,
	children,
}: {
	onPress?: (...args: any[]) => void
	onLongPress?: (...args: any[]) => void
	disabled?: boolean
	lookDisabled?: boolean
	selected?: boolean
	children?: ReactNode
}) {
	const styles = useStyles()

	return (
		<Card
			variant="secondary"
			border={selected ? 'strong' : 'faint'}
			style={[styles.container, selected ? styles.selected : null]}
		>
			<Pressable
				android_ripple={{ borderless: false }}
				disabled={disabled}
				onPress={
					onPress
						? (...args: any[]) => hapticFeedbackWrapper(onPress, ...args)
						: undefined
				}
				onLongPress={
					onLongPress
						? (...args: any[]) => hapticFeedbackWrapper(onLongPress, ...args)
						: undefined
				}
				style={({ pressed }) => [
					styles.content,
					pressed && styles.pressed,
					(disabled || lookDisabled) && styles.disabled,
				]}
			>
				{children}
			</Pressable>
		</Card>
	)
}
