import { Design } from '@valenced/discord/design'
import { FlashList as Shopify } from '@valenced/externals/shopify'
import { useEffect, useState } from 'react'
import { getPresets } from '../../lib/api'
import Preset from '../components/Preset'
import type { Preset as PresetInterface } from '../../lib/api'

const { Stack } = Design

export default function Presets() {
	const [presets, setPresets] = useState<PresetInterface[]>([])

	useEffect(() => {
		getPresets().then(presets => setPresets(presets))
	}, [])

	return (
		<Shopify.FlashList
			data={presets}
			keyExtractor={item => item.id}
			renderItem={({ item }) => <Preset preset={item} />}
			ItemSeparatorComponent={() => <Stack style={{ height: 24 }} />}
			ListFooterComponent={() => <Stack style={{ height: 18 }} />}
		/>
	)
}
