// Migration for stored English text: unify typographic apostrophes (‘ ’ ´ `) to ' and apply the
// reviewed spelling corrections in english-typo-fixes.ts. Korean text is left alone.
// Safe to re-run: documents that are already clean are not touched.

import mongoose from 'mongoose';

import { ENGLISH_TYPO_REGEX_SOURCE, fixEnglishTypos } from './english-typo-fixes.ts';
import {
	normalizeApostrophes,
	normalizeEnglishAnswer
} from '../src/lib/shared/utils/english-text.util.ts';

type Doc = Record<string, unknown> & { _id: unknown };

const APOSTROPHE_PATTERN = '[‘’´`]';
const EXAMPLE_FIELDS = ['targetSentenceTemplate', 'targetFillText'];
const VOCA_FIELDS = ['targetText'];

export function fixEnglishText(text: string): string {
	return fixEnglishTypos(normalizeApostrophes(text));
}

const changes: string[] = [];

/** Fixes the listed string fields of an object; returns null when nothing changed. */
function fixFields<T extends Record<string, unknown>>(value: T, fields: string[]): T | null {
	let changed = false;
	const next: Record<string, unknown> = { ...value };
	for (const field of fields) {
		const current = next[field];
		if (typeof current !== 'string') continue;
		const fixed = fixEnglishText(current);
		if (fixed === current) continue;
		next[field] = fixed;
		changed = true;
		if (normalizeApostrophes(current) !== fixed) changes.push(`${current}  →  ${fixed}`);
	}
	return changed ? (next as T) : null;
}

function fixExamples(value: unknown): unknown[] | null {
	if (!Array.isArray(value)) return null;
	let changed = false;
	const next = value.map((example) => {
		const fixed = fixFields(example as Record<string, unknown>, EXAMPLE_FIELDS);
		if (fixed == null) return example;
		changed = true;
		return fixed;
	});
	return changed ? next : null;
}

function fixSubdocument(value: unknown, fields: string[]): Record<string, unknown> | null {
	return value != null && typeof value === 'object'
		? fixFields(value as Record<string, unknown>, fields)
		: null;
}

type Plan = {
	collection: string;
	filterPaths: string[];
	/** Returns the $set payload for a document, or null when it needs no change. */
	update: (doc: Doc) => Record<string, unknown> | null;
};

const PLANS: Plan[] = [
	{
		collection: 'vocas',
		filterPaths: ['targetText', 'normalizedTargetText'],
		update: (doc) => fixFields(doc, ['targetText', 'normalizedTargetText'])
	},
	{
		collection: 'quizcards',
		filterPaths: EXAMPLE_FIELDS.map((field) => `examples.${field}`),
		update: (doc) => {
			const examples = fixExamples(doc.examples);
			return examples == null ? null : { examples };
		}
	},
	{
		collection: 'quizreports',
		filterPaths: [
			'vocaSnapshot.targetText',
			...EXAMPLE_FIELDS.map((field) => `quizExampleSnapshot.${field}`),
			'proposalAttempts.proposedVoca.targetText',
			...EXAMPLE_FIELDS.map((field) => `proposalAttempts.proposedExample.${field}`)
		],
		update: (doc) => {
			const set: Record<string, unknown> = {};
			const voca = fixSubdocument(doc.vocaSnapshot, VOCA_FIELDS);
			if (voca) set.vocaSnapshot = voca;
			const example = fixSubdocument(doc.quizExampleSnapshot, EXAMPLE_FIELDS);
			if (example) set.quizExampleSnapshot = example;
			if (Array.isArray(doc.proposalAttempts)) {
				let changed = false;
				const attempts = doc.proposalAttempts.map((attempt: Record<string, unknown>) => {
					const proposedVoca = fixSubdocument(attempt.proposedVoca, VOCA_FIELDS);
					const proposedExample = fixSubdocument(attempt.proposedExample, EXAMPLE_FIELDS);
					if (!proposedVoca && !proposedExample) return attempt;
					changed = true;
					return {
						...attempt,
						...(proposedVoca ? { proposedVoca } : {}),
						...(proposedExample ? { proposedExample } : {})
					};
				});
				if (changed) set.proposalAttempts = attempts;
			}
			return Object.keys(set).length > 0 ? set : null;
		}
	}
];

async function main() {
	const args = process.argv.slice(2);
	if (args.some((arg) => arg !== '--write'))
		throw new Error('Usage: npm run vocas:fix-text -- [--write]');
	const write = args.includes('--write');
	const uri = process.env.MONGO_URI?.trim();
	if (!uri) throw new Error('MONGO_URI is required.');

	await mongoose.connect(uri);
	try {
		for (const plan of PLANS) {
			const collection = mongoose.connection.collection<Doc>(plan.collection);
			const docs = await collection
				.find({
					$or: plan.filterPaths.flatMap((path) => [
						{ [path]: { $regex: APOSTROPHE_PATTERN } },
						{ [path]: { $regex: ENGLISH_TYPO_REGEX_SOURCE, $options: 'i' } }
					])
				})
				.toArray();
			const updates = docs.flatMap((doc) => {
				const set = plan.update(doc);
				return set == null
					? []
					: [{ updateOne: { filter: { _id: doc._id }, update: { $set: set } } }];
			});
			if (write && updates.length > 0) await collection.bulkWrite(updates, { ordered: false });
			console.log(
				`${plan.collection}: ${updates.length} documents ${write ? 'updated' : 'to update'}`
			);
		}
		// Re-sync English lookup keys with grading (accents dropped: début → debut).
		const vocas = mongoose.connection.collection<Doc>('vocas');
		const keyDocs = await vocas
			.find(
				{ targetLang: 'en', normalizedTargetText: { $regex: '[^\\x00-\\x7F]' } },
				{ projection: { targetText: 1, normalizedTargetText: 1 } }
			)
			.toArray();
		const keyUpdates = keyDocs.flatMap((doc) => {
			const key = normalizeEnglishAnswer(String(doc.targetText));
			return key === doc.normalizedTargetText
				? []
				: [
						{
							updateOne: {
								filter: { _id: doc._id },
								update: { $set: { normalizedTargetText: key } }
							}
						}
					];
		});
		if (write && keyUpdates.length > 0) await vocas.bulkWrite(keyUpdates, { ordered: false });
		console.log(`vocas lookup keys: ${keyUpdates.length} ${write ? 'updated' : 'to update'}`);

		if (changes.length > 0)
			console.log(`\nSpelling fixes (${changes.length}):\n${changes.join('\n')}`);
		if (!write) console.log('\nDry run: database not changed. Pass --write to save.');
	} finally {
		await mongoose.disconnect();
	}
}

await main();
