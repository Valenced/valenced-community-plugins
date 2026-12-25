import { Tokens } from '@valenced/discord/common/tokens'
import { lookupModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { Pressable } from 'react-native'
import { findReactNode } from './reactTree'
import type { StickerNode } from '../types'
import type { ElementLike } from './reactTree'

type ReportError = (error: unknown) => void
type FavoriteRow = { siblings: unknown[]; index: number; button: ElementLike }
type SheetControls = {
	row?: FavoriteRow
	menu?: { siblings: unknown[]; index: number }
}
type ActionModule = { default?: Record<string, unknown> }

const isFavoriteButton = (node: ElementLike) =>
	typeof node.props?.onPress === 'function' &&
	(node.props.variant === 'primary' || node.props.variant === 'tertiary')

function isDivider(value: unknown) {
	if (!value || typeof value !== 'object') return false
	const type = (value as ElementLike).type
	let name: unknown
	if (typeof type === 'function') name = type.name
	else if (type && typeof type === 'object') {
		if ('displayName' in type) name = type.displayName
		else if ('name' in type) name = type.name
	}
	return name === 'FormDivider' || name === 'Divider'
}

function findSheetControls(root: unknown, moreIcon: unknown): SheetControls {
	let row: FavoriteRow | undefined
	let menu: SheetControls['menu']
	const isMenu = (node: ElementLike) =>
		typeof node.props?.onPress === 'function' &&
		findReactNode(node.props.children, child => child.type === moreIcon) != null
	const visit = (value: unknown) => {
		if (Array.isArray(value)) {
			for (let index = 0; index < value.length; index++) {
				if (index && isDivider(value[index - 1])) {
					const button = findReactNode(value[index], isFavoriteButton)
					if (button) row = { siblings: value, index: index - 1, button }
				}
				if (findReactNode(value[index], isMenu))
					menu = { siblings: value, index }
				visit(value[index])
			}
		} else if (value && typeof value === 'object') {
			visit((value as ElementLike).props?.children)
		}
	}
	visit(root)
	return { row, menu }
}

function invokeNativeFavorite(onPress: () => void, keepSheetOpen: boolean) {
	const [toasts] = lookupModuleWithImportedPath<ActionModule>(
		'modules/toast/native/ToastActionCreators.tsx',
	)
	const toastActions = toasts?.default
	const toastOpen = toastActions?.open
	let sheetActions: Record<string, unknown> | undefined
	let sheetHide: unknown
	if (keepSheetOpen) {
		const [sheetModule] = lookupModuleWithImportedPath<ActionModule>(
			'modules/action_sheet/native/ActionSheetActionCreators.tsx',
		)
		sheetActions = sheetModule?.default
		sheetHide = sheetActions?.hideActionSheet
	}
	if (
		!toastActions ||
		typeof toastOpen !== 'function' ||
		(keepSheetOpen && (!sheetActions || typeof sheetHide !== 'function'))
	)
		throw new Error('Discord favorite feedback actions were not found.')

	toastActions.open = () => undefined
	if (sheetActions) sheetActions.hideActionSheet = () => undefined
	try {
		onPress()
	} finally {
		toastActions.open = toastOpen
		if (sheetActions) sheetActions.hideActionSheet = sheetHide
	}
}

function addFavoriteStar(
	controls: Required<SheetControls>,
	label: 'emoji' | 'sticker',
	keepSheetOpen: boolean,
	reportError: ReportError,
) {
	const { row, menu } = controls
	const isFavorite = row.button.props?.variant === 'tertiary'
	const StarIcon = lookupGeneratedIconComponent(
		isFavorite ? 'StarIcon' : 'StarOutlineIcon',
	)
	const onPress = row.button.props?.onPress
	if (!StarIcon || typeof onPress !== 'function')
		throw new Error('Discord favorite star or action was not found.')
	const triggerFavorite = () => Reflect.apply(onPress, undefined, [])

	const star = (
		<Pressable
			key="expression-utils-favorite-star"
			accessibilityRole="button"
			accessibilityLabel={`${isFavorite ? 'Remove' : 'Add'} ${label} to favorites`}
			accessibilityState={{ selected: isFavorite }}
			hitSlop={8}
			style={{
				width: 32,
				height: 32,
				justifyContent: 'center',
				alignItems: 'center',
			}}
			onPress={() => {
				try {
					invokeNativeFavorite(triggerFavorite, keepSheetOpen)
				} catch (error) {
					reportError(`Favorite ${label} action failed: ${String(error)}`)
				}
			}}
		>
			<StarIcon
				color={
					isFavorite
						? Tokens.default.colors.ICON_FEEDBACK_WARNING
						: Tokens.default.colors.WHITE
				}
				style={{ width: 32, height: 32 }}
			/>
		</Pressable>
	)

	row.siblings.splice(row.index, 2)
	menu.siblings.splice(menu.index, 0, star)
}

function patchFavorite(
	root: unknown,
	label: 'emoji' | 'sticker',
	keepSheetOpen: boolean,
	reportError: ReportError,
) {
	try {
		const moreIcon = lookupGeneratedIconComponent('MoreHorizontalIcon')
		if (!moreIcon) throw new Error('Discord overflow icon was not found.')
		const controls = findSheetControls(root, moreIcon)
		const row = controls.row
		const menu = controls.menu
		if (!row) return
		if (!menu) throw new Error('Discord overflow button was not found.')
		addFavoriteStar({ row, menu }, label, keepSheetOpen, reportError)
	} catch (error) {
		reportError(`Failed to add ${label} favorite star: ${String(error)}`)
	}
}

export function patchEmojiFavoriteStar(
	root: unknown,
	_props: unknown,
	reportError: ReportError,
) {
	patchFavorite(root, 'emoji', false, reportError)
}

function patchStickerFavoriteStar(root: unknown, reportError: ReportError) {
	patchFavorite(root, 'sticker', true, reportError)
}

type StickerDetailProps = Record<string, unknown> & { sticker: StickerNode }
type StickerDetail = (props: StickerDetailProps) => unknown
let originalStickerDetail: StickerDetail | undefined
let wrappedStickerDetail: StickerDetail | undefined
let activeReportError: ReportError | undefined

export function patchStickerDetailFavoriteStar(
	root: unknown,
	reportError: ReportError,
) {
	activeReportError = reportError
	const detail = findReactNode(root, node => {
		const sticker = node.props?.sticker
		return (
			sticker != null &&
			typeof sticker === 'object' &&
			'id' in sticker &&
			typeof sticker.id === 'string' &&
			'guild_id' in sticker &&
			typeof sticker.guild_id === 'string' &&
			!!node.props &&
			'channel' in node.props
		)
	})
	if (!detail?.props || typeof detail.type !== 'function') return

	const original = detail.type as StickerDetail
	if (original !== originalStickerDetail) {
		originalStickerDetail = original
		wrappedStickerDetail = props => {
			const result = original(props)
			if (activeReportError) patchStickerFavoriteStar(result, activeReportError)
			return result
		}
	}
	detail.type = wrappedStickerDetail
}
