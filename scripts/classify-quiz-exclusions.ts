import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

import mongoose from 'mongoose';

import { createLogFile } from './log-file.ts';
import {
	classifyQuizExclusion,
	stripParentheticals,
	type ExclusionContext
} from './voca-exclusion-rules.ts';
import { normalizeLemma, parseWordnetXml } from './wordnet-synonyms.ts';
import { lookupCmuPronunciations } from '../src/lib/server/examples/cmu-pronunciation.ts';
import { MIN_RECOMMENDED_UTILITY_SCORE } from '../src/lib/shared/types/general.type.ts';
import { decodeHtmlEntities } from '../src/lib/shared/utils/html-entity.util.ts';

import type { QuizExclusionRule } from '../src/lib/shared/types/voca.type.ts';

const DEFAULT_WORDNET_PATH = 'dict/wordnet/english-wordnet-2025.xml.gz';
const WRITE_BATCH_SIZE = 1000;
const SAMPLE_SIZE = 40;

type VocaRow = {
	_id: mongoose.Types.ObjectId;
	sourceText: string;
	partOfSpeech: string;
	targetText: string;
	utilityScore?: number | null;
	scoreEvaluationDeferred?: boolean;
	quizExcludedByReportId?: string;
	quizExclusionRule?: QuizExclusionRule;
};

function readOptions(args: string[]) {
	let write = false;
	let wordnetPath = DEFAULT_WORDNET_PATH;
	for (const arg of args) {
		if (arg === '--write') write = true;
		else if (arg.startsWith('--wordnet=')) wordnetPath = arg.slice('--wordnet='.length);
		else throw new Error('Usage: npm run vocas:exclusions -- [--write] [--wordnet=<path.xml.gz>]');
	}
	return { write, wordnetPath: resolve(wordnetPath) };
}

function normalizeTarget(targetText: string): string {
	return normalizeLemma(decodeHtmlEntities(targetText));
}

function isOtherwiseLearnable(row: VocaRow): boolean {
	return (
		typeof row.utilityScore === 'number' &&
		row.utilityScore >= MIN_RECOMMENDED_UTILITY_SCORE &&
		row.scoreEvaluationDeferred !== true &&
		row.quizExcludedByReportId == null
	);
}

async function main() {
	const options = readOptions(process.argv.slice(2));
	const startedAt = new Date();
	const uri = process.env.MONGO_URI?.trim();
	if (!uri) throw new Error('MONGO_URI is required.');

	console.log(`Reading ${options.wordnetPath}`);
	const index = parseWordnetXml(gunzipSync(await readFile(options.wordnetPath)).toString('utf8'));
	const wordnetWords = new Set<string>();
	const irregularVerbLemmas = new Map<string, string[]>();
	for (const [key, entries] of index.entriesByKey) {
		const lemma = key.slice(key.indexOf(':') + 1);
		if (!lemma.includes(' ')) wordnetWords.add(lemma);
		for (const entry of entries) {
			for (const form of entry.forms) {
				if (!form.includes(' ')) wordnetWords.add(form);
				if (entry.pos === 'verb')
					irregularVerbLemmas.set(form, [...(irregularVerbLemmas.get(form) ?? []), lemma]);
			}
		}
	}

	await mongoose.connect(uri);
	try {
		const vocas = mongoose.connection.collection<VocaRow>('vocas');
		const rows = await vocas
			.find(
				{ targetLang: 'en' },
				{
					projection: {
						sourceText: 1,
						partOfSpeech: 1,
						targetText: 1,
						utilityScore: 1,
						scoreEvaluationDeferred: 1,
						quizExcludedByReportId: 1,
						quizExclusionRule: 1
					}
				}
			)
			.toArray();
		console.log(`English vocas: ${rows.length}`);

		const verbPairKey = (sourceText: string, lemma: string) => `${sourceText.trim()}:${lemma}`;
		const learnableVerbPairs = new Set(
			rows
				.filter((row) => row.partOfSpeech === 'verb' && isOtherwiseLearnable(row))
				.map((row) =>
					verbPairKey(row.sourceText, stripParentheticals(normalizeTarget(row.targetText)))
				)
		);
		const learnableAdjectives = new Set(
			rows
				.filter((row) => row.partOfSpeech === 'adjective' && isOtherwiseLearnable(row))
				.map((row) => normalizeTarget(row.targetText))
		);
		const context: ExclusionContext = {
			isEnglishWord: (token) =>
				wordnetWords.has(token) || lookupCmuPronunciations(token).missing.length === 0,
			isLearnableVerbPair: (sourceText, lemma) =>
				learnableVerbPairs.has(verbPairKey(sourceText, lemma)),
			isLearnableAdjective: (lemma) => learnableAdjectives.has(lemma),
			irregularVerbLemmas: (form) => irregularVerbLemmas.get(form) ?? []
		};

		const counts: Record<string, { all: number; learnable: number }> = {};
		const samples: Record<string, string[]> = {};
		const updates: mongoose.mongo.AnyBulkWriteOperation<VocaRow>[] = [];
		let changed = 0;
		let learnableBefore = 0;
		let learnableAfter = 0;
		let written = 0;

		const flush = async () => {
			if (!options.write || updates.length === 0) return;
			const batch = updates.splice(0);
			await vocas.bulkWrite(batch, { ordered: false });
			written += batch.length;
		};

		for (const row of rows) {
			const rule = classifyQuizExclusion(
				{
					sourceText: row.sourceText,
					target: normalizeTarget(row.targetText),
					rawTarget: decodeHtmlEntities(row.targetText).trim()
				},
				context
			);
			const learnable = isOtherwiseLearnable(row);
			if (learnable) {
				learnableBefore += 1;
				if (rule == null) learnableAfter += 1;
			}
			if (rule != null) {
				counts[rule] ??= { all: 0, learnable: 0 };
				counts[rule].all += 1;
				if (learnable) {
					counts[rule].learnable += 1;
					samples[rule] ??= [];
					if (samples[rule].length < SAMPLE_SIZE)
						samples[rule].push(`${row.sourceText} → ${normalizeTarget(row.targetText)}`);
				}
			}

			if ((row.quizExclusionRule ?? null) === rule) continue;
			changed += 1;
			updates.push({
				updateOne: {
					filter: { _id: row._id },
					update:
						rule == null
							? { $unset: { quizExclusionRule: '' } }
							: { $set: { quizExclusionRule: rule } }
				}
			});
			if (updates.length >= WRITE_BATCH_SIZE) await flush();
		}
		await flush();

		const report = {
			startedAt: startedAt.toISOString(),
			mode: options.write ? 'write' : 'dry-run',
			englishVocas: rows.length,
			learnableBefore,
			learnableAfter,
			byRule: counts,
			changed,
			written,
			samples
		};
		const logPath = await createLogFile('quiz-exclusions', 'exclusions', startedAt);
		await writeFile(logPath, `${JSON.stringify(report, null, '\t')}\n`, 'utf8');

		console.log(
			JSON.stringify({ learnableBefore, learnableAfter, byRule: counts, changed }, null, 2)
		);
		console.log(
			options.write
				? `Updated ${written} vocas.`
				: 'Dry run: database not changed. Pass --write to save.'
		);
		console.log(`Report: ${logPath}`);
	} finally {
		await mongoose.disconnect();
	}
}

await main();
