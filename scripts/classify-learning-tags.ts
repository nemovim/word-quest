import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import mongoose from 'mongoose';

import {
	buildLearningTagClassifier,
	learningSenseKey,
	normalizeLearningTerm
} from './learning-tag-rules.ts';
import { createLogFile } from './log-file.ts';
import { buildSpecializedTagClassifier } from './specialized-learning-tags.ts';
import { MIN_RECOMMENDED_UTILITY_SCORE } from '../src/lib/shared/types/general.type.ts';

import type { LearningTag } from '../src/lib/shared/types/learning-goal.type.ts';
import type { VocaCreate } from '../src/lib/shared/types/voca.type.ts';

const DATA_DIRECTORY = 'dict/learning-goals';
const SOURCES = {
	'oanc_wordfreq_written.csv': 'https://lingevo.com/resources/oanc/oanc_wordfreq_written.csv',
	'oanc_wordfreq_spoken.csv': 'https://lingevo.com/resources/oanc/oanc_wordfreq_spoken.csv',
	'3_1_demogvcg_alpha.txt': 'https://ucrel.lancs.ac.uk/bncfreq/lists/3_1_demogvcg_alpha.txt',
	'NAWL_12_with_en_definitions.csv':
		'https://www.newgeneralservicelist.com/s/NAWL_12_with_en_definitions.csv',
	'BSL_120_stats.csv': 'https://www.newgeneralservicelist.com/s/BSL_120_stats.csv',
	'TSL_12_stats.csv': 'https://www.newgeneralservicelist.com/s/TSL_12_stats.csv',
	'toeic-glossary.xml': 'https://exchange.moodlejapan.org/local/oerexchange/download.php?id=9',
	'elsevier_phrasebank.txt':
		'https://raw.githubusercontent.com/liuh886/open-phrasebank/main/phrasebanks/elsevier_phrasebank.txt',
	'nist-statistics-glossary.html': 'https://www.itl.nist.gov/div898/handbook/glossary.htm',
	'nist-dads-terms.html': 'https://xlinux.nist.gov/dads/terms.html'
} as const;
const SAMPLE_SIZE_PER_LEVEL = 5;
const WRITE_BATCH_SIZE = 1000;

type VocaRow = Pick<
	VocaCreate,
	| 'sourceText'
	| 'sourceDefinition'
	| 'partOfSpeech'
	| 'targetText'
	| 'targetDefinition'
	| 'difficultyLevel'
	| 'utilityScore'
	| 'scoreEvaluationDeferred'
	| 'hasExamples'
	| 'quizExcludedByReportId'
	| 'quizExclusionRule'
	| 'learningTags'
> & { _id: mongoose.Types.ObjectId };

async function readDataset(name: keyof typeof SOURCES) {
	const path = join(DATA_DIRECTORY, name);
	try {
		return await readFile(path, 'utf8');
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
	}
	const response = await fetch(SOURCES[name], { signal: AbortSignal.timeout(30_000) });
	if (!response.ok) throw new Error(`Could not download ${name} (${response.status}).`);
	const content = await response.text();
	await mkdir(DATA_DIRECTORY, { recursive: true });
	await writeFile(path, content, 'utf8');
	return content;
}

function isLearnable(row: VocaRow) {
	return (
		row.difficultyLevel != null &&
		(row.utilityScore ?? 0) >= MIN_RECOMMENDED_UTILITY_SCORE &&
		row.scoreEvaluationDeferred !== true &&
		row.hasExamples !== false &&
		row.quizExcludedByReportId == null &&
		row.quizExclusionRule == null
	);
}

async function main() {
	const args = process.argv.slice(2);
	if (args.some((arg) => arg !== '--write'))
		throw new Error('Usage: npm run vocas:tags -- [--write]');
	const write = args.includes('--write');
	const uri = process.env.MONGO_URI?.trim();
	if (!uri) throw new Error('MONGO_URI is required.');
	const startedAt = new Date();
	const [written, spoken, academic, conversation] = await Promise.all([
		readDataset('oanc_wordfreq_written.csv'),
		readDataset('oanc_wordfreq_spoken.csv'),
		readDataset('NAWL_12_with_en_definitions.csv'),
		readDataset('3_1_demogvcg_alpha.txt')
	]);
	const classify = buildLearningTagClassifier(written, spoken, academic, conversation);
	const [
		businessCsv,
		toeicCsv,
		toeicGlossary,
		academicPhrases,
		statisticsGlossary,
		computingGlossary
	] = await Promise.all([
		readDataset('BSL_120_stats.csv'),
		readDataset('TSL_12_stats.csv'),
		readDataset('toeic-glossary.xml'),
		readDataset('elsevier_phrasebank.txt'),
		readDataset('nist-statistics-glossary.html'),
		readDataset('nist-dads-terms.html')
	]);
	const classifySpecialized = buildSpecializedTagClassifier({
		businessCsv,
		toeicCsv,
		toeicGlossary,
		academicPhrases,
		statisticsGlossary,
		computingGlossary
	});

	await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
	try {
		const vocas = mongoose.connection.collection<VocaRow>('vocas');
		const cards = mongoose.connection.collection<{ vocaId: string }>('quizcards');
		const [rows, exampleVocaIds] = await Promise.all([
			vocas
				.find(
					{ targetLang: 'en' },
					{
						projection: {
							sourceText: 1,
							sourceDefinition: 1,
							partOfSpeech: 1,
							targetText: 1,
							targetDefinition: 1,
							difficultyLevel: 1,
							utilityScore: 1,
							scoreEvaluationDeferred: 1,
							hasExamples: 1,
							quizExcludedByReportId: 1,
							quizExclusionRule: 1,
							learningTags: 1
						}
					}
				)
				.sort({ _id: 1 })
				.toArray(),
			cards.distinct('vocaId', { 'examples.0': { $exists: true } })
		]);
		const withExamples = new Set(exampleVocaIds);
		const glossesByTerm = new Map<string, Set<string>>();
		const glossesByHeadword = new Map<string, Set<string>>();
		for (const row of rows) {
			if ((row.utilityScore ?? MIN_RECOMMENDED_UTILITY_SCORE) < MIN_RECOMMENDED_UTILITY_SCORE)
				continue;
			const key = learningSenseKey(row);
			const glosses = glossesByTerm.get(key) ?? new Set<string>();
			glosses.add(row.sourceDefinition.trim());
			glossesByTerm.set(key, glosses);
			const headword = normalizeLearningTerm(row.targetText);
			const allSenses = glossesByHeadword.get(headword) ?? new Set<string>();
			allSenses.add(`${row.partOfSpeech}:${row.sourceDefinition.trim()}`);
			glossesByHeadword.set(headword, allSenses);
		}
		const eligibleByLevel: Record<number, number> = {};
		const byTag = new Map<
			LearningTag,
			{
				total: number;
				eligible: number;
				levels: Record<number, number>;
				samples: Record<number, string[]>;
			}
		>();
		const updates: mongoose.mongo.AnyBulkWriteOperation<VocaRow>[] = [];
		let changed = 0;
		let tagged = 0;
		let updated = 0;
		let eligible = 0;

		async function flush() {
			if (updates.length === 0) return;
			const result = await vocas.bulkWrite(updates.splice(0), { ordered: false });
			updated += result.modifiedCount;
		}

		for (const row of rows) {
			const tags = [
				...new Set([
					...classify(row, (glossesByTerm.get(learningSenseKey(row))?.size ?? 0) > 1),
					...classifySpecialized(
						row,
						(glossesByHeadword.get(normalizeLearningTerm(row.targetText))?.size ?? 0) > 1
					)
				])
			];
			const canAppear = isLearnable(row) && withExamples.has(String(row._id));
			const level = Math.round(row.difficultyLevel ?? 0);
			if (canAppear) {
				eligible += 1;
				eligibleByLevel[level] = (eligibleByLevel[level] ?? 0) + 1;
			}
			if (tags.length > 0) tagged += 1;
			for (const tag of tags) {
				const stats = byTag.get(tag) ?? { total: 0, eligible: 0, levels: {}, samples: {} };
				stats.total += 1;
				if (canAppear) {
					stats.eligible += 1;
					stats.levels[level] = (stats.levels[level] ?? 0) + 1;
					const samples = (stats.samples[level] ??= []);
					const sampleIndex =
						samples.length < SAMPLE_SIZE_PER_LEVEL
							? samples.length
							: Math.floor(Math.random() * stats.levels[level]);
					if (sampleIndex < SAMPLE_SIZE_PER_LEVEL) {
						samples[sampleIndex] =
							`${row.sourceText} → ${row.targetText} (${row.targetDefinition})`;
					}
				}
				byTag.set(tag, stats);
			}

			if ((row.learningTags ?? []).join(',') === tags.join(',')) continue;
			changed += 1;
			if (!write) continue;
			updates.push({
				updateOne: {
					filter: {
						_id: row._id,
						targetText: row.targetText,
						partOfSpeech: row.partOfSpeech,
						sourceDefinition: row.sourceDefinition,
						targetDefinition: row.targetDefinition
					},
					update:
						tags.length === 0 ? { $unset: { learningTags: '' } } : { $set: { learningTags: tags } }
				}
			});
			if (updates.length >= WRITE_BATCH_SIZE) await flush();
		}
		await flush();
		const summary = {
			mode: write ? 'write' : 'dry-run',
			englishVocas: rows.length,
			tagged,
			eligible,
			eligibleByLevel,
			changed,
			updated,
			byTag: Object.fromEntries(
				[...byTag].map(([tag, { total, eligible, levels }]) => [tag, { total, eligible, levels }])
			)
		};
		const report = {
			...summary,
			sources: SOURCES,
			samples: Object.fromEntries([...byTag].map(([tag, { samples }]) => [tag, samples]))
		};
		const path = await createLogFile(
			'learning-tags',
			'tags',
			startedAt,
			`${JSON.stringify(report, null, '\t')}\n`
		);
		console.log(JSON.stringify(summary, null, 2));
		console.log(`Report: ${path}`);
	} finally {
		await mongoose.disconnect();
	}
}

await main();
