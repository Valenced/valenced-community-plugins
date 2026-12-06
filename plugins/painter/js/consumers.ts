export interface PainterConsumer {
	id: string
	name: string
	description: string
}

export interface PainterConsumerManifest {
	id: string
	name: string
	description?: string
}

const consumers = new Map<string, PainterConsumer>()

export function getConsumers(): PainterConsumer[] {
	return Array.from(consumers.values()).sort((a, b) =>
		a.name.localeCompare(b.name),
	)
}

export function trackConsumer(manifest: PainterConsumerManifest): void {
	consumers.set(manifest.id, {
		id: manifest.id,
		name: manifest.name,
		description: manifest.description ?? '',
	})
}

export function untrackConsumer(id: string): void {
	consumers.delete(id)
}
