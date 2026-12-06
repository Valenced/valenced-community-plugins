import { Design } from '@valenced/discord/design'
import { ReactNative } from '@valenced/react'
import { getConsumers } from '../consumers'
import type { PainterConsumer } from '../consumers'

function ConsumerCard({ consumer }: { consumer: PainterConsumer }) {
	const { Card, Text } = Design
	const { View } = ReactNative

	return (
		<Card>
			<View style={{ gap: 4 }}>
				<Text variant="heading-md/semibold">{consumer.name}</Text>
				<Text variant="text-sm/normal">{consumer.description}</Text>
			</View>
		</Card>
	)
}

export default function Consumers() {
	const { FlatList, View } = ReactNative
	const { Text } = Design

	return (
		<View>
			{getConsumers().length > 0 ? (
				<Text style={{ paddingTop: 12 }}>Plugins using this library:</Text>
			) : null}
			<FlatList
				data={getConsumers()}
				keyExtractor={(item: PainterConsumer) => item.id}
				renderItem={({ item }) => <ConsumerCard consumer={item} />}
				ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
				contentContainerStyle={{ padding: 12 }}
				scrollEnabled={false}
			/>
		</View>
	)
}
