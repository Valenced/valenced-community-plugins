/*
 * Vencord, a Discord client mod
 * Copyright (c) 2023 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { SKU_ID } from '../constants'
import decorationToString from './decorationToString'
import type { Decoration } from '../api'

export default (decoration: Decoration) => ({
	asset: decorationToString(decoration),
	skuId: SKU_ID,
})
