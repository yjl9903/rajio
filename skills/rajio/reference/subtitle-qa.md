# Subtitle QA Rules

`rajio check` reports three severity levels. See `rajio check --help` for stage and
language filtering.

- `fatal` indicates invalid data or session state. Fix the underlying problem.
- `error` indicates a problem that seriously hurts readability in ordinary cases.
  Fix it or document a reviewed [intentional exception](#intentional-qa-exceptions).
- `warning` indicates a recommended improvement. Review it in context before deciding
  whether to merge, split, retime, compress, or preserve the subtitle.

These are the subtitle QA thresholds enforced by `rajio check`.

| Rule                 | Warning                                                 | Error                                                                                                                                     |
| -------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Japanese line length | `ja` line exceeds 20 visible non-space characters       | `ja` line exceeds 28 visible non-space characters                                                                                         |
| Chinese line length  | `zh` line exceeds 16 visible non-space characters       | `zh` line exceeds 24 visible non-space characters                                                                                         |
| Line breaks          | 2 lines that still need review after merge-length check | More than 2 lines, or 2 lines that merge within the soft length and should be one line                                                    |
| Subtitle duration    | shorter than 0.5 seconds or longer than 7 seconds       | shorter than 0.3 seconds or longer than 10 seconds                                                                                        |
| Reading speed        | Japanese exceeds 15 chars/s; Chinese exceeds 11 chars/s | Japanese exceeds 20 chars/s; Chinese exceeds 15 chars/s                                                                                   |
| Adjacent gap         | gap is 50-150 ms                                        | gap is under 50 ms                                                                                                                        |
| Punctuation          | none                                                    | ordinary comma/period punctuation, ordinary sentence-ending punctuation, 2+ repeated question/exclamation marks, or punctuation-only line |

Do not satisfy numeric limits by creating unreadable single-character, single-syllable,
or isolated filler subtitles. Prefer natural compression, merging with an adjacent segment,
retiming, or splitting at a semantic pause. Single `？` or `！` is allowed when needed for
intent, but use it sparingly.

Warnings are still work items. Review them in context and either improve the subtitle or
keep the current form because it is more accurate, natural, or comfortable than the
mechanical alternative.

## Intentional QA Exceptions

- Record intentional subtitle QA `error` exceptions with per-segment `skip_checks` in the
  work-stage `segments.toml`. Every skip must name the exact issue code and include a
  reason. Never skip `fatal` data/file/schema/timeline issues, unfinished translation, or
  unreviewed batches. Matched skips are omitted from check output; stale skips still report
  `fatal unused_skip_check`.
