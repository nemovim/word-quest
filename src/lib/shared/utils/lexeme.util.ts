function normalize(value: string): string {
	return value.trim().toLocaleLowerCase('en-US').replace(/\s+/g, ' ');
}

const IRREGULAR_VERBS: Record<string, string[]> = {
	arise: ['arose', 'arisen'],
	awake: ['awoke', 'awoken'],
	be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'],
	bear: ['bore', 'borne', 'born'],
	beat: ['beaten'],
	become: ['became', 'become'],
	befall: ['befell', 'befallen'],
	begin: ['began', 'begun'],
	bend: ['bent'],
	bet: ['bet'],
	bid: ['bid', 'bade', 'bidden'],
	bind: ['bound'],
	bite: ['bit', 'bitten'],
	bleed: ['bled'],
	blow: ['blew', 'blown'],
	break: ['broke', 'broken'],
	breed: ['bred'],
	bring: ['brought'],
	broadcast: ['broadcast'],
	build: ['built'],
	burn: ['burnt'],
	burst: ['burst'],
	buy: ['bought'],
	cast: ['cast'],
	catch: ['caught'],
	choose: ['chose', 'chosen'],
	cling: ['clung'],
	come: ['came', 'come'],
	cost: ['cost'],
	creep: ['crept'],
	cut: ['cut'],
	deal: ['dealt'],
	dig: ['dug'],
	do: ['does', 'did', 'done'],
	draw: ['drew', 'drawn'],
	dream: ['dreamt'],
	drink: ['drank', 'drunk'],
	drive: ['drove', 'driven'],
	dwell: ['dwelt'],
	eat: ['ate', 'eaten'],
	fall: ['fell', 'fallen'],
	feed: ['fed'],
	feel: ['felt'],
	fight: ['fought'],
	find: ['found'],
	flee: ['fled'],
	fling: ['flung'],
	fly: ['flew', 'flown'],
	forbid: ['forbade', 'forbidden'],
	forecast: ['forecast'],
	foresee: ['foresaw', 'foreseen'],
	forget: ['forgot', 'forgotten'],
	forgive: ['forgave', 'forgiven'],
	freeze: ['froze', 'frozen'],
	get: ['got', 'gotten'],
	give: ['gave', 'given'],
	go: ['goes', 'went', 'gone'],
	grind: ['ground'],
	grow: ['grew', 'grown'],
	hang: ['hung'],
	have: ['has', 'had'],
	hear: ['heard'],
	hide: ['hid', 'hidden'],
	hit: ['hit'],
	hold: ['held'],
	hurt: ['hurt'],
	keep: ['kept'],
	kneel: ['knelt'],
	know: ['knew', 'known'],
	lay: ['laid'],
	lead: ['led'],
	lean: ['leant'],
	leap: ['leapt'],
	learn: ['learnt'],
	leave: ['left'],
	lend: ['lent'],
	let: ['let'],
	lie: ['lay', 'lain'],
	light: ['lit'],
	lose: ['lost'],
	make: ['made'],
	mean: ['meant'],
	meet: ['met'],
	mislead: ['misled'],
	mistake: ['mistook', 'mistaken'],
	misunderstand: ['misunderstood'],
	overcome: ['overcame', 'overcome'],
	overhear: ['overheard'],
	oversee: ['oversaw', 'overseen'],
	oversleep: ['overslept'],
	overtake: ['overtook', 'overtaken'],
	overthrow: ['overthrew', 'overthrown'],
	pay: ['paid'],
	prove: ['proven'],
	put: ['put'],
	quit: ['quit'],
	read: ['read'],
	rebuild: ['rebuilt'],
	rid: ['rid'],
	ride: ['rode', 'ridden'],
	ring: ['rang', 'rung'],
	rise: ['rose', 'risen'],
	run: ['ran', 'run'],
	say: ['said'],
	see: ['saw', 'seen'],
	seek: ['sought'],
	sell: ['sold'],
	send: ['sent'],
	set: ['set'],
	sew: ['sewn'],
	shake: ['shook', 'shaken'],
	shed: ['shed'],
	shine: ['shone'],
	shoot: ['shot'],
	show: ['shown'],
	shrink: ['shrank', 'shrunk'],
	shut: ['shut'],
	sing: ['sang', 'sung'],
	sink: ['sank', 'sunk'],
	sit: ['sat'],
	sleep: ['slept'],
	slide: ['slid'],
	sling: ['slung'],
	smell: ['smelt'],
	sow: ['sown'],
	speak: ['spoke', 'spoken'],
	speed: ['sped'],
	spend: ['spent'],
	spill: ['spilt'],
	spin: ['spun'],
	spit: ['spat'],
	split: ['split'],
	spoil: ['spoilt'],
	spread: ['spread'],
	spring: ['sprang', 'sprung'],
	stand: ['stood'],
	steal: ['stole', 'stolen'],
	stick: ['stuck'],
	sting: ['stung'],
	stink: ['stank', 'stunk'],
	strike: ['struck', 'stricken'],
	string: ['strung'],
	strive: ['strove', 'striven'],
	swear: ['swore', 'sworn'],
	sweep: ['swept'],
	swell: ['swollen'],
	swim: ['swam', 'swum'],
	swing: ['swung'],
	take: ['took', 'taken'],
	teach: ['taught'],
	tear: ['tore', 'torn'],
	tell: ['told'],
	think: ['thought'],
	throw: ['threw', 'thrown'],
	thrust: ['thrust'],
	tread: ['trod', 'trodden'],
	undergo: ['undergoes', 'underwent', 'undergone'],
	understand: ['understood'],
	undertake: ['undertook', 'undertaken'],
	undo: ['undoes', 'undid', 'undone'],
	uphold: ['upheld'],
	upset: ['upset'],
	wake: ['woke', 'woken'],
	wear: ['wore', 'worn'],
	weave: ['wove', 'woven'],
	weep: ['wept'],
	win: ['won'],
	wind: ['wound'],
	withdraw: ['withdrew', 'withdrawn'],
	withhold: ['withheld'],
	withstand: ['withstood'],
	wring: ['wrung'],
	write: ['wrote', 'written']
};

function inflections(word: string, partOfSpeech: string): Set<string> {
	const forms = new Set([word]);

	if (partOfSpeech === 'noun' || partOfSpeech === 'verb') {
		forms.add(`${word}s`);
		forms.add(`${word}es`);

		if (/[^aeiou]y$/.test(word)) {
			forms.add(`${word.slice(0, -1)}ies`);
		}
	}

	if (partOfSpeech === 'verb') {
		for (const form of IRREGULAR_VERBS[word] ?? []) forms.add(form);
		forms.add(`${word}ed`);
		forms.add(`${word}ing`);

		if (word.endsWith('ie')) forms.add(`${word.slice(0, -2)}ying`);
		if (word.endsWith('e')) {
			forms.add(`${word}d`);
			forms.add(`${word.slice(0, -1)}ing`);
		}

		if (/[^aeiou]y$/.test(word)) {
			forms.add(`${word.slice(0, -1)}ied`);
		}

		if (/[^aeiou][aeiou][^aeiouwxy]$/.test(word)) {
			forms.add(`${word}${word.at(-1)}ed`);
			forms.add(`${word}${word.at(-1)}ing`);
		}
	}

	return forms;
}

export function isEnglishLexemeSurface(
	targetText: string,
	answerSurface: string,
	partOfSpeech: string
): boolean {
	const targetTokens = normalize(targetText).split(' ');
	const answerTokens = normalize(answerSurface).split(' ');

	if (targetTokens.length !== answerTokens.length) {
		return false;
	}

	let changedTokenCount = 0;

	for (let index = 0; index < targetTokens.length; index += 1) {
		const targetToken = targetTokens[index];
		const answerToken = answerTokens[index];

		if (targetToken === answerToken) {
			continue;
		}

		if (!inflections(targetToken, partOfSpeech).has(answerToken)) {
			return false;
		}

		changedTokenCount += 1;
	}

	return changedTokenCount <= 1;
}
