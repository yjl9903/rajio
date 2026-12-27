# 5. Final Verification

**Read and follow the [Non-Negotiable Rules](../reference/principles.md).**
Confirm the full refinement passes and inspect the subtitles before reporting
completion. Report any unreviewed ranges explicitly.

Read [Subtitle QA Rules](../reference/subtitle-qa.md) before review and validation.

Before reporting completion:

1. Run `rajio check` using its installed CLI help.
2. Treat the result as data validation only.
3. Confirm `session.toml` is not stuck in `failed`, `dirty`, or an unexpected manual stage.
4. Confirm expected output files exist under `output/`.
5. Confirm at least three full-file Chinese refinement passes were performed after the
   sub-agent translation draft. If refinement changed `translation/work/segments.toml`,
   recommit and regenerate exports before reporting completion.
6. Perform manual content QA:
   - proper nouns and fixed terms
   - opening title call and speaker introductions
   - middle section timing and speaker continuity
   - event/work/corner names
   - ending sign-off
   - Chinese readability, subtitle continuity, and terminology consistency
   - unnecessary filler words, repeated expressions, false starts, and direct-translation
     artifacts in Chinese
7. Search final work files for known ASR-confusion variants and glossary terms one last
   time.
8. Perform at least two final spot-check rounds before reporting. Each round should sample
   opening, middle, ending, at least one dense dialogue range, and at least one known
   uncertain range from `description.md`; do not count `rajio check` as a spot-check.
9. Report output files, remaining warnings, assumptions, content-QA limits, and any spots
   needing user judgment.
