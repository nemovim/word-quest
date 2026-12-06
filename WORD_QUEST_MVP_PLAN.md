# Word Quest MVP

`word-quest` is a SvelteKit + MongoDB vocabulary trainer built around AI-generated quiz cards and review state.
The dungeon/RPG layer on top of the quiz is described in `README.md`; this document covers the learning core.

## Data Model

- `voca`
  - One study entry per `sourceText + sourceDefinition + targetText + targetLang` sense pair.
  - Metadata:
    - `difficultyLevel` (adjusted once per learner after their first result; see AI Rules)
    - `utilityScore`
- `quizCard`
  - One quiz asset per `voca`.
  - Holds `examples[]`.
- `quizExample`
  - Subdocument inside `quizCard.examples[]`.
  - Each example contains prompt/answer templates and pronunciation text.
- `review`
  - Progress state keyed by `userId + vocaId + promptLang + answerLang`.
  - Holds spaced-repetition state plus per-example weighting:
    - `reviewStage`
    - `dueAt`
    - `correctCount`
    - `wrongCount`
    - `exampleScoreById`
- `answerMemo`
  - AI answer verdict cache.
  - Cache key: `quizExampleId + promptLang + answerLang + normalizedAnswerText`.
  - Explanation memos (`synonymJudged: false`) never grade an answer.
  - Synonym memos (`synonymJudged: true`) grade synonym answers: `alternateAnswer` means accepted.
- `user`
  - Stores:
    - `_id`
    - `email`
    - `name`
    - `currentLevel`
    - `levelHistory`

## Quiz Flow

- There is one quiz flow. `level test` no longer exists as a separate mode.
- Exact normalized match is always correct.
- Synonym answers (Korean → English only):
  - Candidates: other vocas registered for the same Korean word, and the voca's WordNet
    `synonymTexts`. The answer must be a candidate or a regular inflection of one; another
    form of the required word itself is not a synonym.
  - Only candidates go to the AI synonym judge, once per example and answer (cached).
  - `alternateAnswer` → correct, shown as "유사 답안 인정" with the example's answer.
  - Form or context errors → wrong without HP damage or a used attempt (free retry).
  - `meaning` (WordNet covers every sense of a word) → normal wrong answer.
  - If the AI call fails, the answer is a free retry.
- Other wrong answers stay wrong unless the user later submits the exact answer.
- Client behavior:
  1. Fetch a batch (up to 9 cards) and work through it in order.
  2. A wrong answer keeps the current card; the user retries until correct or pass.
     The 5th wrong answer is submitted as an automatic pass.
  3. There is no client-side requeue. Passed or wrong cards come back through
     the server review schedule (shortest interval: 1 minute).
  4. When the batch runs out, fetch the next batch while the dungeon run is alive.
- Server actions:
  - `POST /api/quiz/batch`
    - Starts a dungeon run, refreshes player state, or returns the next quiz batch.
  - `POST /api/quiz/check`
    - Returns `correct` immediately on exact match and persists review progress.
    - Judges synonym candidates as described above.
    - Returns cached wrong-answer feedback on miss when present.
    - Does not persist review progress on a wrong check, unless the request
      asks to pass on a wrong answer (`passOnWrong`).
  - `POST /api/quiz/pass`
    - Immediately persists the wrong result.
    - Returns the correct answer payload.
  - `POST /api/quiz/judge`
    - Reuses cached wrong-answer feedback when present.
    - Otherwise asks AI once and stores the result in `answerMemo`.
  - `POST /api/quiz/report`
    - Files a user report for a quiz example. Reported vocas are excluded from
      quizzes until an admin resolves the report.

## Level System

- `currentLevel` is a single stored value for the user. New users start at `2`.
- It is recomputed after each persisted `correct` or `pass`.
- Source of truth:
  - The 500 most recently answered distinct `vocaId`s (reviews with at least one answer).
  - Each sample uses the voca `difficultyLevel` and a mastery value from its
    `reviewStage`: `0, 20, 50, 70, 80, 85, 88, 90%`.
- Calculation:
  - Find the level where the expected mastery curve best fits the samples.
    At `level == difficultyLevel` the expected mastery is 80%.
  - A weak prior pulls the result toward the starting level `2`.
  - The result is clamped to `0..10` and rounded to two decimals.
  - Fallback to `2` when there are no samples yet.
- `levelHistory`
  - Seed when empty.
  - Append a new entry when at least 6 hours have passed since the last one.

## New Card Selection

- Due reviews always come first: up to 9, oldest `dueAt` first, random within the same due time.
- If any review is due, the batch contains only those reviews; it is not topped up with new cards.
- New cards are served only when nothing is due.
- New-card candidates must:
  - Have both `difficultyLevel` and `utilityScore`, with `utilityScore >= 2`.
  - Not be score-deferred, report-pending, excluded by a report, or excluded by a rule
    (`quizExclusionRule`; see `README.md`).
  - Have at least one example.
- Difficulty window: `trunc(currentLevel) ± 1`, clamped to `1..10`.
- The batch is split as evenly as possible into easy (`base - 1`), current (`base`)
  and harder (`base + 1`) bands. Inside each band:
  1. `utilityScore` descending
  2. Absolute distance from `currentLevel` ascending
  3. Random
- If a band is short, fill the rest from all window candidates sorted by distance,
  then `utilityScore`, then random.

## AI Rules

- AI card generation (custom words in `/add`) receives:
  - `sourceText`
  - `sourceDefinition`
  - `targetText`
  - `targetDefinition`
  - `targetLang`
- AI returns:
  - `difficultyLevel`
  - `utilityScore`
  - `examples[]`
- Batch re-scoring of registered vocas uses the decision model
  (`npm run vocas:score`); see `README.md`.
- Quiz outcomes adjust `voca.difficultyLevel`:
  - Only on a learner's first persisted result for that voca, in the
    Korean → target direction.
  - The update compares the expected correct rate (from the learner's level)
    with the actual result. The step shrinks as more learners answer the voca.
- `utilityScore` is not changed by quiz outcomes.

## New Word Limit

- Adding a word to your own study records in `/add` is limited to 40 new words
  per rolling 12 hours.
- The dungeon quiz does not use this limit.

## Architecture

- `models`
  - Mongoose schema definitions.
- `repositories`
  - Database reads/writes and POJO mapping.
- `service`
  - Small domain helpers such as review math, user-level rebuild, AI calls, and metadata filling.
- `usecases`
  - Route-facing orchestration for quiz and add flows.
- `server`
  - Server-only modules: DB connection, OpenRouter client, dungeon game state, pronunciation.
- `routes`
  - SvelteKit pages and API entrypoints.

## Verification

- `npm.cmd run test`
- `npm.cmd run check`
- `npm.cmd run fix` (Prettier + ESLint)
