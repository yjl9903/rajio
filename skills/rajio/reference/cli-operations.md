# CLI Operations

## CLI Discovery

Check availability with `command -v rajio`; if unavailable, use `npx rajio ...`.
Consult the installed help for the operation at hand. Use `rajio --help` for workflow
options and the relevant leaf command's `--help` for syntax, defaults, constraints,
formats, and provider configuration. For example, read `rajio segments apply --help`
when preparing a patch.

Use `--json` for machine-readable output and pipe verbose JSON through `jq` to
inspect only needed fields. Pass `--stage` explicitly
for manual segment work, and write batch patches under session-local `patches/`.

Use `rajio check` before manual commits and final reporting. Inspect warnings and reviewed
exceptions in context; passing checks does not replace semantic proofreading or Chinese
refinement. Use clips to compare difficult ASR ranges, then decide edits manually.
Run `clean` only when the user explicitly asks to discard generated workflow artifacts.

## Reviewing and Editing Segments

Use `rajio segments list <session>` to read the actual text in timeline order during
proofreading, translation, and refinement. Include neighboring segments across batches.
Choose one selection mode per invocation.

- Use `--start/--end` or page through the file with `--offset/--limit` for full coverage.
  Time ranges select by segment start. Follow [Batch Boundaries](batch-review.md#batch-boundaries)
  when dividing work so range checks cover the same segments.
- Use `--id` with `--around` to revisit a segment in context.
- Use `--issues` to locate QA findings. Pagination here covers only matching rows.

Do not combine pagination with IDs or time ranges. Read-only scripts may collect counts,
slice check JSON, compare statistics, or validate data shape.

The main agent uses `rajio segments <command> <target>` for edits, splits, merges, and
deletions of semantically empty filler. Use `--stage transcript` for Japanese proofreading
and `--stage translation` for translation and refinement, including after export.

## Failure Handling

- If `rajio check` reports schema, duplicate ID, empty text, invalid time, or overlap
  errors, fix the relevant work file before committing.
- If a committed manual stage becomes `dirty`, inspect the changed work and rerun
  `--commit` only after it passes manual review and validation.
- If the user asks to retry an earlier main workflow step, run the default command with
  `--reset`: `--reset audio` retries audio extraction, `--reset transcript_raw` reruns
  transcription generation, `--reset transcript_work` regenerates the transcript
  work file, `--reset translation_work` regenerates the translation draft, and
  `--reset export` reruns subtitle export.
