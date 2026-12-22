import Page from '@valenced/components/Page'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { ToastActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { lookupModule } from '@valenced/modules/finders'
import { withDependencies, withProps } from '@valenced/modules/finders/filters'
import { useMemo, useRef, useState } from 'react'
import {
	Pressable,
	ScrollView,
	StyleSheet,
	TurboModuleRegistry,
	View,
} from 'react-native'
import { readPalette, readPixels } from './native'
import { paletteOf, Styles, seedsOf } from './seed'
import { DefaultSettings } from './shared'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { TurboModule } from 'react-native'
import type { Palette } from './native'
import type { Style } from './seed'
import type { Settings } from './shared'

const {
	Slider,
	Stack,
	TableRadioGroup,
	TableRadioRow,
	TableRow,
	TableRowGroup,
	Text,
} = Design

const styles = StyleSheet.create({
	content: {
		paddingBottom: 16,
	},
	swatches: {
		flexDirection: 'row',
		gap: 8,
	},
	ring: {
		borderRadius: 22,
		borderWidth: 2,
		padding: 3,
	},
	swatch: {
		borderRadius: 17,
		height: 34,
		width: 34,
	},
	preview: {
		borderRadius: 12,
		height: 24,
		width: 24,
	},
	stylePreview: {
		borderRadius: 12,
		height: 24,
		overflow: 'hidden',
		width: 24,
	},
	half: {
		flex: 1,
		flexDirection: 'row',
	},
})

const SaturationDelay = 300

const StyleLabels: Record<Style, [label: string, subLabel: string]> = {
	tonalSpot: ['Tonal spot', 'Calm colors, the Android default'],
	neutral: ['Neutral', 'Barely tinted'],
	vibrant: ['Vibrant', 'Bold, saturated colors'],
	expressive: ['Expressive', 'Playful, with hues shifted from your color'],
	rainbow: ['Rainbow', 'Colorful accents on plain grays'],
	fruitSalad: ['Fruit salad', 'Bold accents with shifted hues'],
	content: ['Content', 'Stays close to the color you picked'],
	monochrome: ['Monochrome', 'Grayscale'],
}

// Shade 200
function StylePreview({ palette }: { palette: Palette }) {
	return (
		<View style={styles.stylePreview}>
			<View style={[styles.half, { backgroundColor: palette.accent1[4] }]} />
			<View style={styles.half}>
				<View style={{ flex: 1, backgroundColor: palette.accent2[4] }} />
				<View style={{ flex: 1, backgroundColor: palette.accent3[4] }} />
			</View>
		</View>
	)
}

// react-native-image-crop-picker, which Discord bundles for its own image uploads
interface ImageCropPicker extends TurboModule {
	openPicker(options: object): Promise<{ path: string }>
}

interface ColorPickerOptions {
	color: number
	suggestedColors?: string[]
	onSelect(color: number): void
}

interface ColorPickerModule {
	CUSTOM_COLOR_PICKER_KEY: string
	default(options: ColorPickerOptions): void
}

function showColorPicker(options: ColorPickerOptions) {
	const { ordered, relative } = withDependencies
	const [, actionSheet] = lookupModule(withProps('openLazy', 'hideActionSheet'))
	const [, tokens] = lookupModule(withProps('RawColor', 'SemanticColor'))
	const [, colorUtils] = lookupModule(withProps('int2hex', 'hex2int'))

	// modules/color_picker/native/showCustomColorPickerActionSheet.tsx
	const [picker] = lookupModule(
		withProps<ColorPickerModule>('CUSTOM_COLOR_PICKER_KEY').and(
			withDependencies(
				ordered([
					actionSheet!,
					// CustomColorPickerActionSheet.tsx
					ordered([
						tokens!,
						relative(1),
						colorUtils!,
						relative(2),
						actionSheet!,
					]),
				]),
			),
		),
	)

	if (!picker) throw new Error('Color picker is unavailable')
	picker.default(options)
}

async function pickImage() {
	const picker = TurboModuleRegistry.get<ImageCropPicker>('RNCImageCropPicker')
	if (!picker) throw new Error('Image picker is unavailable')

	try {
		const { path } = await picker.openPicker({
			mediaType: 'photo',
			multiple: false,
			cropping: false,
		})
		return seedsOf(await readPixels(path))
	} catch (e) {
		if ((e as { code?: string }).code === 'E_PICKER_CANCELLED') return
		throw e
	}
}

function showErrorToast(e: unknown) {
	ToastActionCreators.open('MATERIAL_YOU_ERROR', {
		text: e instanceof Error ? e.message : String(e),
		variant: 'critical',
	})
}

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

export default function SettingsComponent({
	api: { jsonStorage: storage },
}: Props) {
	const settings: Settings = {
		...DefaultSettings,
		...storage.use(
			x => 'saturation' in x || 'source' in x || 'seed' in x || 'style' in x,
		),
	}

	const [system] = useState(readPalette)
	const [suggestions, setSuggestions] = useState<string[]>([])
	const source = system ? settings.source : 'custom'
	const seed = (source === 'system' && system?.seed) || settings.seed
	// Only the wallpaper has a system style
	const style =
		source === 'custom' && settings.style === 'system'
			? 'tonalSpot'
			: settings.style

	const previews = useMemo(
		() =>
			(Object.keys(Styles) as Style[]).map(
				style => [style, paletteOf(seed, style)] as const,
			),
		[seed],
	)

	const [saturation, setSaturation] = useState(settings.saturation)
	const saturationTimeout = useRef<ReturnType<typeof setTimeout>>(undefined)

	// Recoloring the app on every slider step is slow
	const onSaturationChange = (value: number) => {
		setSaturation(value)
		clearTimeout(saturationTimeout.current)
		saturationTimeout.current = setTimeout(
			() => storage.set({ saturation: value }),
			SaturationDelay,
		)
	}

	const setSeed = (seed: string) => storage.set({ source: 'custom', seed })

	const onPickColor = () => {
		try {
			showColorPicker({
				color: Number.parseInt(settings.seed.slice(1), 16),
				suggestedColors: suggestions,
				onSelect: color =>
					setSeed(`#${(color & 0xffffff).toString(16).padStart(6, '0')}`),
			})
		} catch (e) {
			showErrorToast(e)
		}
	}

	const onPickImage = () => {
		pickImage()
			.then(seeds => {
				if (!seeds) return
				setSuggestions(seeds)
				setSeed(seeds[0]!)
			})
			.catch(showErrorToast)
	}

	return (
		<ScrollView contentContainerStyle={styles.content}>
			<Page>
				<Stack spacing={24}>
					<TableRadioGroup<Settings['source']>
						title="Source"
						value={source}
						onChange={source => storage.set({ source })}
					>
						<TableRadioRow
							value="system"
							label="Wallpaper"
							subLabel={
								system
									? "Your system's Material You colors"
									: "Your system doesn't provide its colors"
							}
							disabled={!system}
						/>
						<TableRadioRow
							value="custom"
							label="Custom color"
							subLabel="A palette generated from a color you pick"
						/>
					</TableRadioGroup>
					{source === 'custom' && (
						<TableRowGroup title="Custom color">
							<TableRow
								icon={<TableRowAssetIcon name="EyeDropperIcon" />}
								label="Color"
								subLabel={settings.seed}
								trailing={
									<View
										style={[styles.preview, { backgroundColor: settings.seed }]}
									/>
								}
								arrow
								onPress={onPickColor}
							/>
							<TableRow
								icon={<TableRowAssetIcon name="ImageIcon" />}
								label="Pick from image"
								subLabel={
									suggestions.length ? (
										<Stack spacing={8}>
											<Text variant="body-xs/medium" color="text-muted">
												Colors found in your image
											</Text>
											<View style={styles.swatches}>
												{suggestions.map(color => (
													<Pressable
														key={color}
														accessibilityLabel={color}
														onPress={() => setSeed(color)}
														style={[
															styles.ring,
															{
																borderColor:
																	color === settings.seed
																		? color
																		: 'transparent',
															},
														]}
													>
														<View
															style={[
																styles.swatch,
																{ backgroundColor: color },
															]}
														/>
													</Pressable>
												))}
											</View>
										</Stack>
									) : (
										'Suggests colors from a photo'
									)
								}
								arrow
								onPress={onPickImage}
							/>
						</TableRowGroup>
					)}
					<TableRadioGroup<Settings['style']>
						title="Style"
						value={style}
						onChange={style => storage.set({ style })}
					>
						{[
							...(source === 'system' && system
								? [
										<TableRadioRow
											key="system"
											value="system"
											icon={<StylePreview palette={system} />}
											label="System"
											subLabel="Exactly what your system uses"
										/>,
									]
								: []),
							...previews.map(([style, palette]) => (
								<TableRadioRow
									key={style}
									value={style}
									icon={<StylePreview palette={palette} />}
									label={StyleLabels[style][0]}
									subLabel={StyleLabels[style][1]}
								/>
							)),
						]}
					</TableRadioGroup>
					<TableRowGroup title="Colors">
						<TableRow
							icon={<TableRowAssetIcon name="PaintPaletteIcon" />}
							label="Saturation"
							trailing={
								<Text variant="body-sm/medium" color="text-muted">
									{`${Math.round(saturation * 100)}%`}
								</Text>
							}
							subLabel={
								<Stack spacing={8}>
									<Text variant="body-xs/medium" color="text-muted">
										How strongly backgrounds, text and outlines take the
										palette's colors.
									</Text>
									<Slider
										step={0.05}
										minValue={0}
										maxValue={3}
										value={saturation}
										onChange={onSaturationChange}
									/>
								</Stack>
							}
						/>
					</TableRowGroup>
				</Stack>
			</Page>
		</ScrollView>
	)
}
