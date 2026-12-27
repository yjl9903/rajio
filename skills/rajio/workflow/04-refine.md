# 4. Refine Chinese Subtitles

**Read and follow the [Non-Negotiable Rules](../reference/principles.md).**
The main agent must read the entire subtitle file in context on every pass.
Use `rajio check` only to catch regressions.

Read [Subtitle QA Rules](../reference/subtitle-qa.md) before review and validation.
For source-content doubts, read [Source Review](../reference/source-review.md).

After the first draft export, the main agent must perform at least three full-file
Chinese refinement passes over `translation/work/segments.toml`. The pre-export draft
review does not count toward these passes. The main agent should keep
iterating while meaningful improvements remain. This is not a
substitute for the sub-agent batch translation stage: do not use these passes to fill
large missing sections or redo the whole translation from scratch. Use them to raise the
already translated draft to final subtitle quality.

Preserve the committed draft's structure unless a change clearly improves accuracy,
readability, or subtitle continuity. Do not break the Subtitle QA Rules, timeline
integrity, required fields, segment IDs, or transcript alignment. If refinement changes
the work file after export, recommit `translation_work` and regenerate export output.

Required refinement pass loop:

For each Chinese refinement pass, follow these steps exactly:

1. Read `translation/work/segments.toml` from start to end in timeline order as actual
   `ja`/`zh` subtitle text, using `rajio segments list` windows or ranges with neighboring
   context until the full file is covered. This full read is mandatory; do not replace it
   with `rg`, `rajio check`, issue summaries, issue lists, issue IDs, examples, filters,
   or statistics.
2. Edit the Chinese subtitles for style, flow, tone, concision, consistency, and viewing
   comfort. Update matching `ja`, glossary, or `description.md` entries only when the
   Chinese review exposes a confirmed source or term problem.
3. Run the translation checks for `zh` and `ja` only as regression checks. Final
   refinement starts from a committed draft that should already have no blocking
   `fatal` or `error` issues; if this pass introduces any new `fatal` or `error`, fix it
   immediately. Warnings may guide inspection, but this pass is not mechanical warning
   cleanup.
4. Reread every segment changed in this pass one by one in its final subtitle form, with
   neighboring context for boundary flow.
5. If the reread finds a style, meaning, flow, or consistency problem, fix it. If checks
   show a new `fatal` or `error`, fix it immediately. Then repeat steps 3-4.
6. Count the pass complete only after the full-file read, editorial pass, regression
   checks, and changed-segment reread are all done.

Refinement requirements:

- Perform at least three full-file Chinese refinement passes before final verification. A
  pass must make a deliberate full-file check for text quality, not only run `rajio check`.
- Each refinement pass must satisfy the manual review definition in
  [Non-Negotiable Rules](../reference/principles.md): read the actual `ja`/`zh` segment text in
  timeline order with neighboring context, using `rajio segments list` windows or ranges
  to cover the full file. Warning lists, statistics, scripted transformations, and
  validation output may guide where to look, but they do not count as a refinement pass.
- Do not substitute `rg` searches, `rajio check` summaries, `rajio check --verbose` issue
  lists, issue IDs, examples, or filtered issue views for full-file reading. They are only
  navigation aids; the pass counts only when the subtitle text itself was read and edited
  in order.
- Read the Chinese subtitles continuously across adjacent segments, not only segment by
  segment. Repair places where the text reads like isolated translated fragments.
- Enforce global term consistency for names, programs, corners, events, works, products,
  hashtags, recurring jokes, honorific choices, and fixed phrases.
- Match register, tone, and speaker intent to the local context: casual speech should not
  become stiff, jokes should not become flat, and emotional emphasis should not disappear.
- Prefer natural Simplified Chinese subtitle language over literal completeness. Compress
  harmless repetition and spoken clutter when the source meaning, rhythm, and speaker
  personality are preserved.
- Clean up filler-heavy Chinese, wordiness, and direct translation artifacts, including
  but not limited to redundant interjections, duplicated words or clauses, repeated
  subjects, over-explicit pronouns, stalled false starts, stiff connectives, explanatory
  padding, and literal translations of Japanese hesitation. Treat these as review
  candidates rather than a fixed deletion list; delete or rewrite them when they only
  mirror source disfluency or make the subtitle read like prose instead of subtitles.
- Check pronouns, ellipses, omitted subjects, callbacks, and topic shifts against nearby
  Japanese context so Chinese lines do not become ambiguous or misleading.
- Smooth sentence flow across subtitle boundaries while keeping each subtitle readable on
  its own timing. Avoid awkward trailing fragments created only to satisfy line limits.
- Revisit glossary decisions in `description.md`; update it when a better confirmed term
  or style rule is chosen, then apply that choice consistently through the full file.
- Search for stale draft assumptions, mixed translations of the same term, untranslated
  Japanese, accidental simplified/traditional mismatches, and Chinese punctuation noise.
- Preserve meaningful speaker style differences where the source supports them, but do
  not over-characterize beyond the audio/video evidence.
- If a Chinese issue suggests a Japanese subtitle mistake, check the source. For a
  confirmed mistake, fix the `ja`/`zh` pair in `translation/work/segments.toml`, update
  `description.md` if needed, and rerun the translation checks. Record unresolved doubts.

During and after refinement, validate with:

```bash
rajio check /path/to/session --json --stage translation --language zh --level warning
rajio check /path/to/session --json --stage translation --language ja --level warning
```

After the final refinement pass, run export reset with commit. This commits dirty
`translation_work` when refinement changed it, and otherwise just regenerates export from
the existing committed translation:

```bash
rajio /path/to/session --reset export --commit --continue=until-manual
```

If the final refined translation still has intentional Chinese QA exceptions, inspect them
first as documented in [Translate And Polish Chinese](03-translate.md), add exact per-segment `skip_checks`, then rerun the same commit
and export reset command:

```bash
rajio /path/to/session --reset export --commit --continue=until-manual
```

Expected final output:

- `output/*.ja.srt`
- `output/*.zh.srt`
- `output/*.ja-zh.ass`

Next: [5. Final Verification](05-verify.md).
