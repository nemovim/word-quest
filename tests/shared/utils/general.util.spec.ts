import { describe, expect, it } from 'vitest';

import { toPojo } from '$lib/shared/utils/general.util';

describe('toPojo', () => {
	it('returns null and undefined as-is', () => {
		expect(toPojo(null)).toBeNull();
		expect(toPojo(undefined)).toBeUndefined();
	});

	it('normalizes dates, toJSON objects, arrays, and non-finite numbers like JSON serialization', () => {
		const input = {
			_id: {
				toJSON: () => '65f000000000000000000001'
			},
			createdAt: new Date('2026-06-01T00:00:00.000Z'),
			omitted: undefined,
			nested: {
				fn: () => 1,
				list: [1, undefined, Number.NaN, Number.POSITIVE_INFINITY, { ok: true }]
			}
		};

		expect(toPojo(input)).toEqual({
			_id: '65f000000000000000000001',
			createdAt: '2026-06-01T00:00:00.000Z',
			nested: {
				list: [1, null, null, null, { ok: true }]
			}
		});
	});
});
