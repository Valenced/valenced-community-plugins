import { FlashList } from '@shopify/flash-list'
import { getAssets } from '@valenced/assets'
import Page from '@valenced/components/Page'
import SearchInput from '@valenced/components/SearchInput'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import {
	AlertActionCreators,
	ToastActionCreators,
} from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { Clipboard } from '@valenced/externals/react-native-clipboard'
import { debounce } from '@valenced/utils/callback'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { useCallback, useMemo, useState } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import type { Asset, AssetId } from '@valenced/assets/types'
import type { Metro } from '@valenced/modules/types'

const { AlertModal, AlertActionButton, TableRow, TableRowGroup, Text } = Design

const Displayable = new Set(['png', 'jpg', 'svg', 'webp'])
const UndisplayableFallback = {
	jsona: 'PaperIcon',
	lottie: 'ImageFileIcon',
	webm: 'CirclePlayIcon-primary',
	ttf: 'LanguageIcon',
	default: 'UnknownGameIcon',
}

export default function AssetBrowserSettingScreen() {
	const [search, setSearch] = useState('')
	const debouncedSetSearch = useCallback(debounce(setSearch, 100), [])
	const assets = useMemo(() => [...getAssets()], [])

	const filteredAssets = useMemo(
		() =>
			!search.length
				? assets
				: assets.filter(asset =>
						asset.name.toLowerCase().includes(search.toLowerCase()),
					),
		[assets, search],
	)

	return (
		<Page spacing={16}>
			<SearchInput
				onChange={(v: string) => {
					debouncedSetSearch(v)
				}}
				size="md"
			/>
			<FlashList
				data={filteredAssets}
				contentContainerStyle={styles.listContainer}
				fadingEdgeLength={32}
				maintainVisibleContentPosition={{ disabled: true }}
				keyExtractor={(asset: Asset) =>
					asset.id ? asset.id.toString() : `${asset.name}.${asset.type}`
				}
				renderItem={({
					item: asset,
					index,
				}: {
					item: Asset
					index: number
				}) => (
					<AssetDisplay
						asset={asset}
						end={index === filteredAssets.length - 1}
						id={asset.id}
						moduleId={asset.moduleId}
						start={!index}
					/>
				)}
			/>
		</Page>
	)
}

function AssetDisplay({
	id,
	moduleId,
	asset,
	start,
	end,
}: {
	id: AssetId
	moduleId?: Metro.ModuleID
	asset: Asset
	start?: boolean
	end?: boolean
}) {
	const isDisplayable = Displayable.has(asset.type)
	const metadata = [
		['ID', id.toString()],
		['Type', asset.type],
	] as [string, string, unpressable?: boolean, hiddenInText?: boolean][]

	metadata.push(
		moduleId
			? ['Module ID', moduleId.toString()]
			: [
					'Custom asset',
					'This is a custom asset registered by a plugin.',
					true,
					true,
				],
	)

	return (
		<TableRow
			end={end}
			icon={
				isDisplayable ? (
					<Image source={id} style={styles.smallPreview} />
				) : (
					<TableRowAssetIcon
						name={
							asset.type in UndisplayableFallback
								? UndisplayableFallback[
										asset.type as keyof typeof UndisplayableFallback
									]
								: UndisplayableFallback.default
						}
						variant="danger"
					/>
				)
			}
			label={asset.name}
			onPress={() => {
				openAssetDisplayAlert(asset, id, metadata)
			}}
			start={start}
			subLabel={metadata
				.filter(([, , , hiddenInText]) => !hiddenInText)
				.map(([name, value]) => `${name}: ${value ?? 'N/A'}`)
				.join('  •  ')}
			variant={isDisplayable ? 'default' : 'danger'}
		/>
	)
}

const CopyIcon = lookupGeneratedIconComponent('CopyIcon')

function openAssetDisplayAlert(
	asset: Asset,
	id: AssetId,
	metadata: [string, string, unpressable?: boolean, ...unknown[]][],
) {
	const isDisplayable = Displayable.has(asset.type)

	AlertActionCreators.openAlert(
		'asset-display',
		<AlertModal
			actions={<AlertActionButton text="Close" variant="secondary" />}
			title={
				<View style={{ flex: 1, width: '100%' }}>
					{isDisplayable ? (
						<Image source={id} style={styles.preview} />
					) : (
						<PreviewUnavailable type={asset.type} />
					)}
				</View>
			}
			extraContent={
				<>
					<TableRowGroup>
						{[['Name', asset.name], ...metadata].map(
							([name, value, unpressable]) => (
								<TableRow
									key={id}
									label={name}
									onPress={
										unpressable
											? undefined
											: () => {
													Clipboard.setString(value)

													ToastActionCreators.open(
														'VALENCED_ASSET_BROWSER_COPIED',
														{
															icon: CopyIcon,
															text: `Copied ${name} to clipboard`,
														},
													)
												}
									}
									subLabel={value}
								/>
							),
						)}
					</TableRowGroup>
					<Text color="text-feedback-critical" variant="body-xs/semibold">
						Note: Asset IDs and module IDs are not consistent between app
						launches and app versions respectively and should only be used when
						absolutely needed.
					</Text>
				</>
			}
		/>,
	)
}

function PreviewUnavailable({ type }: { type: string }) {
	return (
		<Text
			color="text-feedback-critical"
			style={styles.centeredText}
			variant="body-sm/medium"
		>
			Asset type {type.toUpperCase()} is not supported for preview.
		</Text>
	)
}

const styles = StyleSheet.create({
	listContainer: {
		paddingBottom: 16,
	},
	smallPreview: {
		height: 32,
		width: 32,
	},
	preview: {
		flex: 1,
		width: 'auto',
		height: 192,
		resizeMode: 'contain',
	},
	centeredText: {
		width: '100%',
		textAlign: 'center',
	},
})
