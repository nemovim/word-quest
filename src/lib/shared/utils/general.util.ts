export function clampNumber(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

export function roundTo2(value: number): number {
	return Math.round(value * 100) / 100;
}

export function toPojo<T>(data: unknown): T {
	if (data === undefined || data === null) return data as T;
	const type = typeof data;
	if (type === 'number') return (Number.isFinite(data) ? data : null) as T;
	if (type !== 'object') return data as T;
	if (data instanceof Date) return data.toISOString() as T;
	if (Array.isArray(data)) {
		const result = new Array(data.length);
		for (let i = 0; i < data.length; i += 1) {
			const item = data[i];
			result[i] =
				item === undefined || typeof item === 'function' || typeof item === 'symbol'
					? null
					: toPojo(item);
		}
		return result as T;
	}
	if (typeof (data as { toJSON?: unknown }).toJSON === 'function') {
		return toPojo((data as { toJSON: () => unknown }).toJSON());
	}
	if (data instanceof Map) {
		return {} as T;
	}
	const record = data as Record<string, unknown>;
	const result: Record<string, unknown> = {};
	for (const key of Object.keys(record)) {
		const value = record[key];
		if (value === undefined || typeof value === 'function' || typeof value === 'symbol') {
			continue;
		}
		result[key] = toPojo(value);
	}
	return result as T;
}

export function formatCountdown(seconds: number): string {
	return `${Math.floor(seconds / 60)}분 ${seconds % 60}초`;
}
