# Non-Negotiable Rules

## Faithfulness

- Preserve what speakers mean, including their tone, jokes, and intent. Never invent
  details to make a line sound smoother.
- Correct recognition errors. Preserve a speaker's actual slip, wrong guess, hesitation,
  or self-correction when it matters to the meaning, timing, or character of the exchange.
- Check uncertain wording against the [source](source-review.md). If the evidence is
  inconclusive, report the doubt and keep tentative readings separate from confirmed facts.

## Subtitle Quality

- Aim for accurate, natural subtitles that are comfortable to watch. Read adjacent
  subtitles as connected dialogue and keep names, terms, and recurring phrases consistent.
- Treat `rajio check` as a technical baseline. Inspect warnings in context and preserve
  accuracy, readability, timing, and tone when deciding how to address them.

## Manual Review

- Read every segment in your scope in timeline order, with enough neighboring dialogue
  to judge meaning, timing, and continuity across boundaries.
- Checks, search results, suggested patches, and spot checks cannot replace this reading.
  Report any unread ranges and leave the stage incomplete until they have been reviewed.
- Use scripts only for read-only support. Never use them to generate subtitles, patch
  operations, or `skip_checks`, or to edit work files.

## Agent Ownership

- Assign every first-draft proofreading and translation batch to a sub-agent. If workers
  are unavailable, stop at the affected manual stage and explain the blocker.
- Workers put subtitle edits only in their assigned [batch patches](batch-review.md)
  and validate them with a dry run. Only the main agent may apply a patch after review.
- The main agent plans batches, resolves terminology, reviews the whole file across
  batches, and performs [Chinese refinement](../workflow/04-refine.md) after draft export.
  It owns validation, commits, exports, and final reporting.

## Privacy and Authorization

- Explain that the configured transcription provider receives audio. Upload audio only
  with the user's authorization, including when retranscribing clips.
- Never use separate AI or API calls to bulk-translate subtitle ranges.

## Data Integrity

- Keep raw transcripts and checkpoints read-only. The main agent may edit subtitles
  only in the active work file. During translation and refinement, correct confirmed
  Japanese errors alongside the Chinese in `translation/work/segments.toml`. Leave the
  committed transcript unchanged.
- The main agent keeps `description.md` current as the source of truth for media metadata,
  user notes, context, glossary, fixed terms, style, and unresolved questions.
  Keep patches and clip review artifacts inside the session.
