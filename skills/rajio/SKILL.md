---
name: rajio
description: Use only when explicitly asked to use rajio for Japanese audio/video subtitle translation.
metadata:
  author: OneKuma
  version: '0.2.1'
---

# Rajio

Use this skill to translate Japanese audio/video into polished, carefully proofread
subtitles with `rajio`: prepare context, extract audio, transcribe Japanese, proofread
the transcript, run multi-round Simplified Chinese translation and review, polish the
final subtitle text, and export SRT/ASS files.

Do not use this skill unless the user explicitly asks for the rajio skill or asks you to
create polished Chinese subtitles from Japanese audio/video with rajio.

## Non-Negotiable Rules

**You MUST read and follow the [Non-Negotiable Rules](reference/principles.md)
before starting or resuming any stage.**

## Workflow

Read the workflow document for the current step. Load shared references when the step
requires them; do not load all workflow and reference documents at startup.
Read [CLI Operations](reference/cli-operations.md) before running rajio commands, and use
its failure-handling section when a manual stage becomes dirty or a reset is requested.

| Step | Read when |
| --- | --- |
| [0. Prepare The Session](workflow/00-prepare.md) | Starting a session or preparing media and context |
| [1. Run To Transcript Work](workflow/01-transcribe.md) | Running automatic stages or investigating main transcription failure |
| [2. Proofread And Polish Japanese](workflow/02-proofread.md) | Proofreading transcript_work or assigning a proofread batch |
| [3. Translate And Polish Chinese](workflow/03-translate.md) | Translating translation_work or assigning a translation batch |
| [4. Refine Chinese Subtitles](workflow/04-refine.md) | Refining the exported translation draft |
| [5. Final Verification](workflow/05-verify.md) | Verifying final outputs and reporting completion |

The CLI's terminal `done` state does not replace Chinese refinement and final verification.
