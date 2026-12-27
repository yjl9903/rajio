# Source Review

Check existing evidence first. Before uploading a clip, confirm that the user's
authorization covers that audio and provider. If it does not, workers report the
doubt to the main agent and continue with the available evidence.

- Use `rajio clips` commands for difficult source-video ranges that need independent
  retranscription for comparison. Clip outputs are sidecar review artifacts only; do not
  treat them as automatic replacements for `transcript/work/segments.toml`.
- Use `rajio frames` when audio and notes cannot resolve on-screen names, text, objects,
  or actions. Request a few relevant time points or a short range, then inspect the
  returned images. Do not scan the full video by default.

## Transcript Review

For complex, noisy, overlapped, or suspicious ASR ranges, the main agent or a sub-agent may
use `rajio clips transcribe` to retranscribe the original media time range as sidecar
evidence. Then use
`rajio clips list <session> --json` and `rajio clips show <session> <id> --json` to compare the alternate
transcript against `transcript/work/segments.toml`. Clip output is reference material; do
not treat it as an automatic replacement.

## Translation Review

If a translation problem points back to an uncertain or messy source-audio range, use
`rajio clips transcribe` for that original media time range and inspect it with
`rajio clips show <session> <id> --json`. Compare the result with the surrounding dialogue.
If the Japanese is clearly wrong, correct the `ja`/`zh` pair in `translation/work/segments.toml`
only. Workers propose the correction in their patch. The main agent applies it and
records any unresolved doubts in `description.md`. Leave the committed transcript unchanged.

## Failure Handling

- Clip failures do not block the main workflow.
