# Rajio Sub-Agent Batches

Use this document whenever the main agent spawns sub-agents for `transcript_work` or
`translation_work`.

The worker prompts in [Proofread](../workflow/02-proofread.md#transcript-proofread-worker-prompt)
and [Translate](../workflow/03-translate.md#translation-worker-prompt) are mandatory templates. The main agent may fill in session
paths, labels, ranges, known context, and tool-specific delivery details, but must not
remove or weaken the worker contract, manual-review requirements, dry-run requirement for patches,
submission reread loop, command boundaries, or final reporting requirements.

## Sub-Agent Batch Contract

- Spawn sub-agents for every `transcript_work` proofread batch and every
  `translation_work` translation batch. If sub-agent tooling is unavailable, stop and
  report that manual stages cannot be completed under this skill.
- Run sub-agent batches within the active concurrency/thread limit, and close or release
  completed workers before spawning more.
- Read the mandatory worker prompt in the active workflow before spawning sub-agents:
  [Transcript Proofread Worker Prompt](../workflow/02-proofread.md#transcript-proofread-worker-prompt)
  or [Translation Worker Prompt](../workflow/03-translate.md#translation-worker-prompt).
- The main agent owns batch planning, patch application, glossary decisions, consistency
  QA, final full-file Chinese refinement, `description.md`, `rajio check`, commits,
  exports, and final reporting.

## Main Agent Rules

### Batch Boundaries

Plan batches from the current work file after any suggested patches have been resolved.
`segments list` selects subtitles by start time, while patch validation checks every
subtitle overlapping the specified range. A cut inside a subtitle can make the next
worker responsible for a missing translation in the previous batch.

- Cover every segment exactly once with adjacent `[start, end)` ranges. Place each cut
  in a gap or at a shared endpoint. No segment may straddle a cut. For example, if one
  segment ends at 1.2s and the next starts at 1.5s, cut at 1.5s.
- Keep overlapping segments together. If necessary, extend the batch until the next
  safe cut. Check both sides before dispatch and use the same exact bounds in the
  assignment and patch metadata.
- Workers read neighbors for context only. Report any edit that would cross a boundary
  to the main agent. Recheck boundaries after timing changes and regroup affected
  batches if needed. Never ignore a blocking issue to make a batch pass.

### Spawning Workers

- Use lightweight context. Do not full-history fork rajio batch workers.
- If the sub-agent tool supports roles, spawn batch workers as `worker`.
- Respect the environment's spawn limit. By default, run at most 6 sub-agents at the same
  time; if the environment allows fewer, use the actual lower limit.
- Before spawning, generate a short random `worker label` string for each worker. Give
  each worker one non-overlapping assigned source-media time range as `start` and `end`
  seconds. Do not spawn a worker until the label and time range are known.
- Tell every worker that they are not alone in the workspace and must not revert or
  overwrite edits made by other agents.

### Worker Inputs

Before spawning a worker, provide:

- absolute session path and absolute skill root (the directory containing `SKILL.md`).
  Expand every `<session>` and `<skill>` path in the prompt before sending it.
- worker label
- stage: `transcript` or `translation`
- assigned source-media time range, as `start` and `end` seconds
- `description.md` path; tell the worker to read it for context, glossary, fixed phrases,
  style, and uncertainty
- whether the user's authorization covers uploading clips to the configured provider
- output format expected by the main agent

Workers must follow the provided prompt and the [Non-Negotiable Rules](principles.md).
Read [Subtitle QA Rules](subtitle-qa.md) when validation or QA rules are unclear.
Read the installed leaf-command `--help` when command syntax, patch fields, or output
structure is unclear.

### No Changes Needed

If a fully reviewed batch needs no changes, reread the entire range with neighboring
context and report `no-change` with the label, range, coverage, doubts, warning rationale,
and boundary risks. Skip the patch and dry-run steps. Empty patches are invalid.

Before accepting the report, the main agent checks the unchanged range using the
assigned stage (`transcript` or `translation`) and exact bounds.

```bash
rajio check <session> --stage <stage> --start <start> --end <end> --json
```

Inspect the counts and remaining warnings. Require zero fatal and error issues and
complete coverage, including a translation for every retained segment in translation
work. Resolve or reassign blockers. The whole-file review and validation still apply.

### Patch Output

- Workers write patch files under the provided session root: `<session>/patches/<stage>/`.
- Patch files must include top-level `created_by`, `start`, and `end` matching the
  worker label and assigned source-media time range.
- Name patch files as `<worker-label>-<time-range>.toml`, for example
  `a1b2c3-0000s-0600s.toml` or `f8d9e0-0600s-1214s.toml`. When reporting a patch path,
  use the absolute path.
- After writing a patch file, workers must run `rajio segments apply --dry-run`,
  use the check summary to keep improving the patch, and report the final dry-run
  summary. A worker patch is not ready while the dry-run still reports any
  `fatal` or `error` issue in the assigned range. If a remaining `fatal`/`error`
  cannot be fixed by the worker, the worker must submit a blocker report, not a ready
  patch. The blocker report must list each remaining issue identifier: segment ID plus
  issue code for segment issues, or file/global issue code for non-segment issues, with
  the reason it remains.

### Worker Manual Review

- Workers must manually review every segment in their assigned range by reading subtitle
  text in timeline order with enough neighboring context to judge meaning, continuity,
  terminology, timing, and subtitle comfort.
- Use `rajio segments list` with the appropriate [selection mode](cli-operations.md#reviewing-and-editing-segments)
  to read the actual subtitle text in manageable batches.
  Do not rely only on `rajio check` summaries, generated patch suggestions, or
  validation examples.
- Do not use ad hoc automation scripts to edit `segments.toml`, generate subtitle text,
  generate proofread/translation patch operations, or add `skip_checks`. Write patch
  operations from reviewed segment text and validate them with `rajio segments apply
  --dry-run`.
- Automation scripts are allowed only for non-editing support such as counting segments,
  slicing JSON output for inspection, or validating data shape. They must support manual
  review, not replace reading and judgment.
- If part of the assigned range was not read segment by segment in context, report that
  range as unreviewed. Do not call the batch polished or complete.
- Search commands such as `rg` may help locate text, but they do not count as reading the
  assigned subtitles. A worker who substitutes search hits or QA summaries for full
  segment-by-segment reading has not met the batch contract.

### Worker Command Boundaries

Workers may use these commands when needed:

- `rajio segments list`: inspect assigned-range segments and surrounding IDs without
  editing files.
- `rajio segments apply --dry-run`: preview a patch, inspect affected rows, and review
  remaining check issues without writing changes. When using `--verbose --json`, pipe the
  output through `jq` to select the fields you need; read `rajio segments apply --help`
  for the output structure and examples.
- `rajio clips list/show`: find and inspect existing clips for the assigned time range.
- `rajio clips transcribe`: with [upload authorization](principles.md#privacy-and-authorization),
  transcribe difficult, noisy, overlapped, or suspicious audio
  ranges. Clip output is reference material only; workers still need to decide the final
  segment text. Clip failures do not block the assigned batch.

Forbidden commands and actions:

- run rajio default commands that advance, reset, or export the session
- run rajio clean commands
- run non-dry-run `rajio segments apply` or other `rajio segments` commands that write
  changes

### Main Agent Ownership

- The main agent owns batch boundaries, glossary decisions, patch application,
  cross-batch consistency, `description.md`, validation, commits, exports, and final
  reporting.
- Workers leave commits, exports, raw transcript files, and global glossary policy to the
  main agent.
