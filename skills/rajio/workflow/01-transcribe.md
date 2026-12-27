# 1. Run To Transcript Work

**Read and follow the [Non-Negotiable Rules](../reference/principles.md).**
Explain the audio upload and obtain the user's authorization before transcription.

Before automatic stages, run:

```bash
rajio doctor /path/to/session
```

`rajio doctor` reports the rajio CLI version and update-check result first. Confirm the CLI version matches the [SKILL.md](../SKILL.md) frontmatter `metadata.version`; if they differ, or doctor reports a newer version is available or update checking failed, report that before starting automatic stages. It also validates runtime configuration and provider access using the target directory for `.env` loading. Do not start transcription until `rajio doctor` passes or the environment issue is resolved.

Run:

```bash
rajio /path/to/session --continue=until-manual
```

Expected result: rajio creates or reads `session.toml`, extracts audio, transcribes
Japanese, writes raw transcript artifacts, creates `transcript/work/segments.toml`, and
stops at `transcript_work`.

Wait for `transcript/raw/checkpoints/input-*.toml` or
`transcript/raw/checkpoints/input-*.error.log`. Do not restart while requests may still be in
flight unless there is a clear CLI/provider failure.

Treat automatically created work segments as a draft.

Rajio may write suggested patches under
`transcript/work/suggested-patches/`, but never applies them automatically. Review them during
the [proofread stage](02-proofread.md).

Continue with [Proofread And Polish Japanese](02-proofread.md).

## Failure Handling

- If the main workflow's `transcript_raw` stage fails, inspect
  `transcript/raw/checkpoints/input-*.error.log`, check
  credentials, provider access, media path, ffmpeg, and ffprobe, report the likely cause and
  recommended next step to the user, then pause work. Do not retry main transcription, reset
  its artifacts, or continue downstream stages unless the user explicitly asks for it.
  A matching completed checkpoint is reused on retry; use `--reset transcript_raw` only when the
  user asks to start a full new transcription round.
