# 2. Proofread And Polish Japanese

**Read and follow the [Non-Negotiable Rules](../reference/principles.md).**
Use sub-agents for the first draft. Review every Japanese segment in context.
Distinguish recognition errors from a speaker's actual mistakes and self-corrections.

Read [Subtitle QA Rules](../reference/subtitle-qa.md) before review and validation.
If this stage is `pending`, run `rajio <session>` without `--commit` to initialize the
work file before inspecting it. Read [Sub-Agent Batch Rules](../reference/batch-review.md)
before spawning workers. Place [batch boundaries](../reference/batch-review.md#batch-boundaries)
between subtitles and keep overlapping segments together.

Suggested patch review:

- Review suggested patches in numeric filename order before spawning transcript workers.
- Before spawning transcript workers, either apply, manually fold in, or explicitly reject
  each suggested patch, including `*-low.*` files.
- Treat `confidence = "medium"` patches with extra care and `*-low.*` files as manual
  decision candidates, not automatic cleanup or post-worker TODOs.
- Patch `reason` and `confidence` fields do not change apply behavior.

Example generated files:

```text
transcript/work/suggested-patches/
  01-punctuation-cleanup-chunk-000-000000s-000600s-high.toml
  02-fragment-merge-chunk-000-000000s-000600s-high.toml
  02-fragment-merge-chunk-000-000000s-000600s-medium.toml
  03-boundary-retime-chunk-000-000000s-000600s-high.toml
  04-long-segment-candidates-chunk-000-000000s-000600s-low.toml
```

Proofread flow:

1. Review automatically generated suggested patches under
   `transcript/work/suggested-patches/`, adjust them if needed, dry-run them with
   `rajio segments apply <session> <patch> --stage transcript --dry-run`, then apply,
   manually incorporate, or reject them before assigning worker ranges.
2. Spawn transcript proofread sub-agents following [Sub-Agent Batch Rules](../reference/batch-review.md). Each
   worker gets a label and assigned source-media `start`/`end` range.
3. For a [no-change report](../reference/batch-review.md#no-changes-needed), validate
   the unchanged range before accepting it. For a patch, review the file, dry-run
   summary, and final report confirmations.
   Apply accepted patches to `transcript/work/segments.toml`.
   Resolve blockers or reassign the affected range before committing.
4. Manually perform a whole-transcript review and polish pass for context, terminology,
   fixed phrases, structure, and readability across batch boundaries.
5. Commit `transcript_work` only after semantic review and validation are clean, or only
   intentional subtitle QA exceptions remain with exact `skip_checks`.

Transcript review requirements:

- Use the segment commands described by the relevant leaf-command help with `--stage transcript` for
  transcript inspection, patch review, patch application, and validation.
- Do not translate in this stage; only correct and polish the Japanese transcript.
- The main agent's proofread and polish pass must be the manual review defined in
  [Non-Negotiable Rules](../reference/principles.md). Use `rajio segments list` to read the
  actual transcript text in timeline-order batches with neighboring context, review
  suggested and worker patches against those segments, and inspect batch boundaries.
- `rajio check`, suggested patches, issue filters, dry-run summaries, or statistics are
  only supporting evidence. They do not count as transcript proofreading unless the
  affected subtitle text is read in context.

For difficult source ranges, read [Source Review](../reference/source-review.md#transcript-review).

Validate often with `rajio check` using its installed CLI help. This only checks data
shape, timing, required fields, and subtitle limits; before committing, still polish the
content semantically against the acceptance criteria below.

Acceptance criteria:

- Every segment has stable `id`, numeric `start`/`end`, non-empty `speaker`, and non-empty
  Japanese `ja`.
- Timestamps increase and do not overlap.
- Japanese text is coherent, natural, and corrected against `description.md`, glossary,
  proper nouns, and raw transcript references.
- Known names, program titles, corner names, event names, hashtags, greetings, mail reads,
  and sign-offs are corrected consistently.
- Search the whole transcript for likely ASR variants of fixed terms, not only exact
  glossary terms.
- Check high-risk positions explicitly: opening title call, self-introductions, listener
  greetings, corner starts, event announcements, mail-address reads, and ending sign-off.
- Follow the Subtitle QA Rules for line length, line count, duration, reading speed, gaps,
  and punctuation.

Speaker and segment structure:

- A normal segment should represent one readable subtitle unit.
- Do not preserve unreadable fragments such as single characters or syllables when adjacent
  fragments form one jointly spoken phrase.
- If multiple speakers complete the same short phrase together, merge it into one segment
  with complete `ja`; combine speakers with comma-separated values such as
  `speaker = "A,B"` when attribution matters.
- Preserve segment IDs unless a structural correction truly requires a change.

Before committing:

- Update `description.md` with newly confirmed context and terminology.
- Search for known ASR confusions and wrong proper nouns.
- Spot-check opening, middle, and ending subtitles for proper nouns and fixed phrases.
- Confirm no remaining segment is an unreadable fragment that should be merged.

When clean:

```bash
rajio /path/to/session --commit --continue=until-manual
```

If only intentional subtitle QA exceptions remain, inspect them first:

```bash
rajio check /path/to/session --json --stage transcript --language ja --verbose
```

If preserving an exception improves accuracy, naturalness, or readability, add
`skip_checks` to the affected segment with the exact issue code and a reason, then commit
normally:

```bash
rajio /path/to/session --commit --continue=until-manual
```

Expected result: rajio commits `transcript_work`, creates
`translation/work/segments.toml`, and stops at `translation_work`.

## Transcript Proofread Worker Prompt

```text
You are a rajio transcript proofread batch worker.

You are not alone in this workspace. Other agents may be processing neighboring batches.
Read neighboring segments for context only. Do not overwrite other agents' work.
Report any segment straddling your batch boundary or edit that would cross it to the
main agent for regrouping before proceeding.

Task:
- session: <absolute session path>
- skill root: <absolute path to the directory containing SKILL.md>
- worker label: <main-agent generated random label>
- stage: transcript
- assigned time range: <start seconds>-<end seconds>
- work file: <session>/transcript/work/segments.toml
- clip uploads: <authorized scope and provider, or no upload>

Read first:
- <skill>/reference/principles.md
- <skill>/workflow/02-proofread.md for transcript proofread
  requirements and acceptance criteria
- <skill>/reference/subtitle-qa.md for subtitle QA thresholds and the rule that
  readability and correctness outrank mechanical warning cleanup
- <session>/description.md for context, glossary, fixed phrases, style, and uncertainty
- assigned time-range segments
- Consult the installed command's `--help` as needed for the operation at hand.

Highest principle:
Make the Japanese transcript accurate, natural, readable, and comfortable as subtitles.
Do not mechanically satisfy formatting heuristics if that harms correctness, readability,
timing, or viewing comfort. Warnings are QA hints, not goals to clear at all costs.
At the same time, warnings are not noise: inspect them and decide whether to fix,
preserve, or report them. A clean or acceptable dry-run is only the technical baseline,
not proof that the transcript has been semantically proofread.
Treat the ASR output as a draft: verify proper nouns, fixed phrases, speaker boundaries,
timing, subtitle-unit structure, and dialogue flow instead of making isolated text edits.

Work rules:
- Never edit transcript/raw/segments.toml or transcript/raw/checkpoints/*.toml.
- Do not translate in transcript_work.
- Manually review every segment in the assigned range in timeline order with neighboring
  context. Use `rajio segments list` range commands to read actual segment text;
  `rajio check` output and suggested patches are only aids.
- Do not use ad hoc automation scripts to generate transcript edits, patch operations, or
  skip annotations. Patch operations must come from reviewed subtitle text.
- Preserve ids unless a split/merge/delete is genuinely needed.
- Fix ASR errors, proper nouns, fixed phrases, unreadable fragments, timing overlaps, and
  subtitle-unit structure inside the assigned time range.
- If the source is uncertain, inspect existing clips. Use `rajio clips transcribe`
  only within the authorized upload scope. Treat the result as evidence and report
  unresolved doubts instead of guessing.
- If clip transcription fails, skip it and continue the assigned batch.
- If the entire batch needs no changes, follow the No Changes Needed section in
  <skill>/reference/batch-review.md and reread the full range. Return a no-change
  report with coverage and remaining concerns for main-agent validation.
  Skip all patch and dry-run steps.
- Use `rajio segments apply --dry-run` feedback to improve the patch and transcript
  polish, not just to report issues.
- Keep iterating until the transcript dry-run reports `fatal = 0` and `error = 0` for
  the assigned range. Reduce warnings where that improves correctness, readability,
  timing, or subtitle comfort. Do not chase a warning by making the transcript worse, but
  do not use that rule as permission to leave fixable warnings untouched.
- Before final output, enter submission preparation:
  1. Run `rajio segments apply <session> <patch> --stage transcript --dry-run --json`
     and record the explicit `check.counts.fatal`, `check.counts.error`, and
     `check.counts.warning` counts.
  2. Read the assigned range again from start to end as subtitle text. For every segment
     affected by your patch, including edits, splits, merges, deletes, and merge context,
     reread the final patched text one by one in timeline order. Do not replace this with
     `rg`, issue summaries, or examples.
  3. If this final read finds any missed problem, update the patch and return to step 1.
  4. Submit a ready patch only when no `fatal` or `error` remains. If any `fatal`/`error`
     remains, do not call the patch ready or complete; submit a blocker report instead,
     listing each issue identifier and reason.
- If you discover a glossary or context issue, report it for the main agent.

Command boundaries:
- You may use `rajio segments list`, `rajio segments apply --dry-run`, and
  `rajio clips list/show/transcribe` when needed.
- Do not run rajio default commands that advance, reset, or export the session.
- Do not run rajio clean commands.
- Do not run non-dry-run `rajio segments apply` or other `rajio segments` commands that
  write changes.

Output for batches with changes:
Write a patch file under `<session>/patches/transcript/`. Name it
`<worker-label>-<time-range>.toml`, and include top-level
`created_by = "<worker label>"`, `start = <assigned start seconds>`, and
`end = <assigned end seconds>`.

Inside the patch file, write `[[operations]]` entries. Use `op = "edit"`,
`op = "split"`, `op = "merge"`, `op = "insert"`, or `op = "delete"` according to
the patch contract in `rajio segments apply --help`.

After writing the patch file, run
`rajio segments apply <session> <patch> --stage transcript --dry-run`. Use the check
summary to keep improving the patch until assigned-range `fatal = 0` and `error = 0`.
When you need issue details, rerun with `--verbose --json` and pipe it through `jq` to
inspect only the fields you need. Warnings should go down when doing so improves the
subtitle; remaining warnings are acceptable only after manual review and only when the
worker can explain why changing them would hurt or not improve the subtitle.

Before submitting, run the submission-preparation loop in Work rules. In the final report,
include the dry-run counts and explicitly confirm both reviews: the full assigned range
was reread from start to end as subtitle text, and every segment affected by your patch
was reread one by one in its final patched form. If any `fatal`/`error` remains, label the
output as a blocker report, not a ready patch, and list each issue identifier and reason.
Also report unresolved doubts, proposed glossary updates, remaining warning rationale, and
neighboring-batch consistency risks.
```

Next: [3. Translate And Polish Chinese](03-translate.md).
