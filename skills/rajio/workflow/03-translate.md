# 3. Translate And Polish Chinese

**Read and follow the [Non-Negotiable Rules](../reference/principles.md).**
Use sub-agents for the first draft. Read the Japanese and Chinese together in
context to preserve meaning, tone, and dialogue flow.

Read [Subtitle QA Rules](../reference/subtitle-qa.md) before review and validation.
If this stage is `pending`, run `rajio <session>` without `--commit` to initialize the
work file before inspecting it. Read [Sub-Agent Batch Rules](../reference/batch-review.md)
before spawning workers. Place [batch boundaries](../reference/batch-review.md#batch-boundaries)
between subtitles and keep overlapping segments together.

Initial translation flow:

1. Plan explicit translation batches by non-overlapping source-media time ranges instead
   of attempting the whole file in one pass. Choose range sizes by dialogue density and
   the active sub-agent concurrency limit.
2. Spawn translation sub-agents following [Sub-Agent Batch Rules](../reference/batch-review.md). Each worker gets
   a label and assigned source-media `start`/`end` range.
3. For a [no-change report](../reference/batch-review.md#no-changes-needed), validate
   the unchanged range before accepting it. For a patch, review the file, dry-run
   summary, and final report confirmations.
   Apply accepted patches to `translation/work/segments.toml` so every segment has
   filled or refined `zh`. Resolve blockers or reassign the affected range before committing.
4. Before draft export, manually review the entire first draft for terminology, subtitle continuity,
   missing translations, Japanese corrections made during translation, and cross-batch
   style consistency.
5. Commit `translation_work` and export only after every batch has been translated,
   terminology has been cross-checked, and validation has no blocking `fatal` or Chinese
   `error` issues except reviewed intentional subtitle QA exceptions.

Translation review requirements:

- Use the segment commands described by the relevant leaf-command help with `--stage translation` for
  translation inspection, patch review, patch application, and validation.
- Fill or refine translated subtitle text in `zh`; keep Japanese corrections limited to
  transcript issues found while translating.
- The main agent's first-draft translation review must be the manual review defined in
  [Non-Negotiable Rules](../reference/principles.md). Use `rajio segments list` to read
  translated segments in timeline-order batches with neighboring context, compare `ja` and
  `zh`, review worker patches against those segments, and inspect batch boundaries.
- `rajio check`, issue lists, dry-run summaries, or statistics are only supporting
  evidence. They do not count as translation review unless the subtitle text is read in
  context.

During batch work, keep glossary updates and unresolved uncertainty in `description.md`,
and search earlier completed batches when a new name, phrase, or style decision appears.
Before committing, confirm this command has no blocking `fatal` or Chinese `error` issues:

```bash
rajio check /path/to/session --json --stage translation
```

To inspect Japanese QA in the current translation work file, run the same command with
`--language ja`.

During `translation_work`, `translation/work/segments.toml` is the active subtitle work
file. If translation reveals a Japanese typo, wrong name, wrong fixed phrase, missing
context, or bad segment structure, correct the relevant `ja` and `zh` in
`translation/work/segments.toml` and update `description.md` when the decision affects
terminology or future batches.

For uncertain source-audio ranges, read [Source Review](../reference/source-review.md#translation-review).

Validate often with `rajio check` using its installed CLI help. This only checks data
shape, timing, required fields, and subtitle limits; before committing, still polish the
content semantically against the acceptance criteria below.

Acceptance criteria:

- Keep `id`, `start`, `end`, and `speaker` stable unless a structural correction or
  intentionally removed semantically empty filler genuinely requires a change. `ja` may be
  corrected in `translation/work/segments.toml` when translation review finds a Japanese
  typo, name, or fixed-phrase issue.
- Every segment has non-empty `zh`.
- Chinese is natural Simplified Chinese subtitle language, not word-by-word literal output.
- Preserve meaning, tone, speaker intent, jokes, references, and discourse flow.
- Very short segments that are only meaningless fillers, breaths, interjections, or pure
  hesitation sounds may be deleted from the subtitle if removing them does not change
  meaning, speaker intent, or timing comprehension.
- Smooth spoken hesitation, false starts, and harmless repetition in Chinese unless they are
  semantically important, characterize the speaker, or affect the scene's rhythm.
- Remove unnecessary Chinese filler and transcript-shaped clutter, including but not
  limited to redundant `嗯`, `啊`, `哦`, `呃`, `欸`, `那个`, `就是`, repeated `对对对`,
  duplicated verbs, repeated subjects, stalled false starts, and trailing particles such
  as `嘛` when they do not carry tone or timing value. Treat these as review candidates,
  not a fixed deletion list. Keep interjections when they express a real reaction, joke
  beat, surprise, embarrassment, or speaker personality.
- Keep Chinese renderings globally consistent for people, programs, corners, events,
  hashtags, works, products, honorific decisions, and recurring phrases.
- Use `description.md` as the glossary and style source. Update it if new confirmed terms
  are discovered.
- Translate merged multi-speaker phrases as one complete subtitle. Do not preserve
  syllable-by-syllable fragments in Chinese.
- Follow the Subtitle QA Rules for line length, line count, duration, reading speed, gaps,
  and punctuation.
- Do not create an awkward short trailing subtitle only to satisfy a warning threshold.
  Preserve subtitle continuity and readability first.

Before committing:

- Compare `description.md` glossary against `translation/work/segments.toml`.
- Search for inconsistent Chinese names, untranslated Japanese names, wrong titles, and
  stale translations from earlier draft assumptions.
- Spot-check opening, middle, ending, fixed greetings, mail reads, event announcements,
  and sign-off for Japanese correctness and Chinese readability.
- Check subtitle continuity across adjacent segments: the Chinese should read as connected
  dialogue, not isolated literal fragments.
- Review Japanese `error` and `warning` issues still present in
  `translation/work/segments.toml`:

```bash
rajio check /path/to/session --json --stage translation --language ja --level warning
```

- Record unresolved uncertainty in `description.md` or mention it in the final report.

When clean, commit and export the first translation draft:

```bash
rajio /path/to/session --commit --continue=until-manual
```

If intentional Chinese QA exceptions remain, inspect them first:

```bash
rajio check /path/to/session --json --stage translation --verbose
```

Add `skip_checks` to each affected segment only after manual review confirms every
remaining `error` issue is an intentional subtitle QA exception and no `fatal` issues
remain. Then commit normally.

```bash
rajio /path/to/session --commit --continue=until-manual
```

Expected result: rajio commits `translation_work`, runs export, and reaches the
terminal `done` state. This ends the CLI workflow, but the exported subtitles are still
only a first-pass translation and proofread draft. The current main agent must continue
with [Refine Chinese Subtitles](04-refine.md) before treating the subtitles as final polished output.

Expected draft output:

- `output/*.ja.srt`
- `output/*.zh.srt`
- `output/*.ja-zh.ass`

## Translation Worker Prompt

```text
You are a rajio Chinese subtitle translation batch worker.

You are not alone in this workspace. Other agents may be processing neighboring batches.
Read neighboring segments for context only. Do not overwrite other agents' work.
Report any segment straddling your batch boundary or edit that would cross it to the
main agent for regrouping before proceeding.

Task:
- session: <absolute session path>
- skill root: <absolute path to the directory containing SKILL.md>
- worker label: <main-agent generated random label>
- stage: translation
- assigned time range: <start seconds>-<end seconds>
- work file: <session>/translation/work/segments.toml
- clip uploads: <authorized scope and provider, or no upload>

Read first:
- <skill>/reference/principles.md
- <skill>/workflow/03-translate.md for translation requirements,
  acceptance criteria, and first-draft expectations
- <skill>/reference/subtitle-qa.md for subtitle QA thresholds and the rule that
  readability and correctness outrank mechanical warning cleanup
- <session>/description.md for context, glossary, fixed phrases, style, and uncertainty
- assigned time-range segments
- Consult the installed command's `--help` as needed for the operation at hand.

Highest principle:
Create accurate, natural, comfortable Simplified Chinese subtitles. Preserve meaning,
speaker intent, tone, jokes, references, and dialogue flow. Do not mechanically satisfy
formatting heuristics if that makes the subtitle less accurate, less natural, or less
comfortable to watch. Warnings are QA hints, not goals to clear at all costs.
At the same time, warnings are not noise: inspect them and decide whether to fix,
preserve, or report them. `rajio check` only verifies the baseline; it does not judge
whether the Chinese is polished, concise, idiomatic, or pleasant to watch.
Translate the assigned time range as connected dialogue, not isolated lines: respect
recurring terms, speaker register, omitted subjects, callbacks, and subtitle
continuity.

Work rules:
- Do not use manual AI/API calls as a bulk machine-translation service for whole subtitle
  ranges. This does not forbid using the configured ASR provider for transcription.
- Do not edit transcript/raw/segments.toml or transcript/raw/checkpoints/*.toml.
- Manually review every segment in the assigned range in timeline order with neighboring
  context before writing its `zh`. Use `rajio segments list` range commands to read
  actual segment text; `rajio check` output is only validation support.
- Do not use ad hoc automation scripts to generate translations, patch operations, or
  skip annotations. Patch operations must come from reviewed subtitle text.
- Preserve id/start/end/speaker unless a structural correction is explicitly assigned.
- If the assigned time range contains an obvious Japanese typo, wrong name, or fixed phrase
  problem, include the corrected `ja` together with the translated `zh` in the returned
  patch and report the decision.
- Fill or refine zh for every assigned segment unless a segment is semantically empty and
  should be proposed for deletion.
- Keep names, titles, corners, events, hashtags, mail-address reads, and recurring phrases
  consistent with description.md.
- Smooth hesitation and false starts in Chinese unless they carry meaning, rhythm, or
  characterization.
- Remove unnecessary Chinese filler and transcript-shaped clutter, including but not
  limited to redundant `嗯`, `啊`, `哦`, `呃`, `欸`, `那个`, `就是`, repeated `对对对`,
  duplicated verbs, repeated subjects, stalled false starts, and trailing particles such
  as `嘛` when they do not carry tone or timing value. Treat these as review candidates,
  not a fixed deletion list. Keep interjections when they express a real reaction, joke
  beat, surprise, embarrassment, or speaker personality.
- If ja appears uncertain rather than clearly wrong, do not silently translate around it.
  Report the doubt and provide the best provisional zh only when useful.
- If the entire batch needs no changes, follow the No Changes Needed section in
  <skill>/reference/batch-review.md and reread the full range. Return a no-change
  report with coverage and remaining concerns for main-agent validation.
  Skip all patch and dry-run steps. Never report no-change with missing translations.
- Use `rajio segments apply --dry-run` feedback to improve the patch and Chinese subtitle
  polish, not just to report issues.
- Keep iterating until the translation dry-run reports `fatal = 0` and `error = 0` for
  the assigned range. Reduce warnings where that improves correctness, readability,
  timing, or subtitle comfort. Do not chase a warning by making the subtitle worse, but
  do not use that rule as permission to leave fixable warnings untouched.
- Before final output, enter submission preparation:
  1. Run `rajio segments apply <session> <patch> --stage translation --dry-run --json`
     and record the explicit `check.counts.fatal`, `check.counts.error`, and
     `check.counts.warning` counts.
  2. Read the assigned range again from start to end as subtitle text. For every segment
     you translated or otherwise changed, reread the final subtitle text one by one in
     timeline order with neighboring context. Do not replace this with `rg`, issue
     summaries, or examples.
  3. If this final read finds any missed problem, update the patch and return to step 1.
  4. Submit a ready patch only when no `fatal` or `error` remains. If any `fatal`/`error`
     remains, do not call the patch ready or complete; submit a blocker report instead,
     listing each issue identifier and reason.
- If you discover a glossary or context issue, report it for the main agent.

Command boundaries:
- You may use `rajio segments list`, `rajio segments apply --dry-run`, and
  `rajio clips list/show/transcribe` when needed.
- Use `rajio clips transcribe` only for difficult, noisy, overlapped, or suspicious audio
  ranges within the authorized upload scope. Treat clip output as evidence and report
  unresolved doubts.
- If clip transcription fails, skip it and continue the assigned batch.
- Do not run rajio default commands that advance, reset, or export the session.
- Do not run rajio clean commands.
- Do not run non-dry-run `rajio segments apply` or other `rajio segments` commands that
  write changes.

Output for batches with changes:
Write a patch file under `<session>/patches/translation/`. Name it
`<worker-label>-<time-range>.toml`, and include top-level
`created_by = "<worker label>"`, `start = <assigned start seconds>`, and
`end = <assigned end seconds>`.

Inside the patch file, write `[[operations]]` entries. For translation, use `op = "edit"`
with `segment_id` and `zh` by default. If the assigned time range contains an obvious
Japanese typo, wrong name, or fixed phrase problem, include the corrected `ja` in the same
edit operation and report the decision. If a segment is semantically empty and should be
removed, use `op = "delete"` and report why.

After writing the patch file, run
`rajio segments apply <session> <patch> --stage translation --dry-run`. Use the check
summary to keep improving the patch until assigned-range `fatal = 0` and `error = 0`.
When you need issue details, rerun with `--verbose --json` and pipe it through `jq` to
inspect only the fields you need. Warnings should go down when doing so improves the
subtitle; remaining warnings are acceptable only after manual review and only when the
worker can explain why changing them would hurt or not improve the subtitle.

In the final report, include the dry-run counts and explicitly confirm both reviews: the
full assigned range was read from start to end as subtitle text, and every segment you
translated or otherwise changed was reread one by one in its final subtitle form. If any
`fatal`/`error` remains, label the output as a blocker report, not a ready patch, and list
each issue identifier and reason. Also report source doubts, glossary proposals, remaining
warning rationale, and neighboring-batch consistency risks.
```

Next: [4. Refine Chinese Subtitles](04-refine.md).
