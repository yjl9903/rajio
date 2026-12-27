import type { Breadc } from 'breadc';
import stringWidth from 'fast-string-width';
import { z } from 'zod';

import { numberInput } from '../utils/cast.js';
import { extractFrames, resolveFrameRequest, type FrameResult } from './extract.js';

const secondsInput = z
  .string()
  .trim()
  .regex(/^(?:\d+(?:\.\d*)?|\.\d+)$/)
  .pipe(numberInput);

export function registerFrameCommands(app: Breadc): void {
  app
    .command('frames', {
      summary: 'Extract PNG frames from a source video',
      text: `Frames are saved under the session directory or beside the input video. Extraction runs locally and leaves the session and workflow unchanged.

Use --at for specific times. For a range, specify --start and --end with either --count or --interval. Times are in seconds from the start of the video.

Frame directory shape:

frames/
  frame-120000-121000/       # range in milliseconds
    frame.toml               # frame times and image checksums
    frame-120000-000.png     # 120.000 s, first frame in the range
    frame-120400-010.png     # 120.400 s, 10 frames later at 25 fps
    frame-120800-020.png

PNG names use the actual frame time in milliseconds and the frame number within the range, starting at 0. With --at, the earliest and latest times define the range. A single time uses a directory such as frame-120000/.

Repeating a range on the same video reuses existing PNGs and fills in missing or damaged images. If the directory belongs to another video or range, rajio adds a numeric suffix.`,
      examples: [
        {
          comment: 'Extract two frames from a session and print the result as JSON.',
          command: 'rajio frames /path/to/session --at 120,123.45 --json'
        },
        {
          comment: 'Take one frame from the middle of each five-second interval.',
          command: 'rajio frames /path/to/video.mp4 --start 120 --end 150 --count 6'
        },
        {
          comment: 'Take a frame every five seconds, starting at 120 seconds.',
          command: 'rajio frames /path/to/video.mp4 --start 120 --end 150 --interval 5s'
        },
        {
          comment: 'Extract frames 0, 10 and 20 from a one-second range at 25 fps.',
          command: 'rajio frames /path/to/video.mp4 --start 120 --end 121 --interval 10f'
        }
      ]
    })
    .argument('<target>', 'Existing session directory, session.toml, or local video file.')
    .option(
      '--at <seconds>',
      'Comma-separated times in seconds. Preserves order and removes duplicates.',
      {
        cast: z
          .string()
          .transform((value) => value.split(','))
          .pipe(z.array(secondsInput))
      }
    )
    .option('--start <seconds>', 'Inclusive range start in source-video seconds.', {
      cast: secondsInput
    })
    .option('--end <seconds>', 'Exclusive range end in source-video seconds.', {
      cast: secondsInput
    })
    .option('--count <n>', 'Sample the midpoint of each of n equal parts.', {
      cast: secondsInput.pipe(z.number().int().positive())
    })
    .option(
      '--interval <step>',
      'Start at --start and step by seconds (0.5 or 0.5s) or frames (10f).'
    )
    .option(
      '--json',
      'Print output_dir and frames (time, path) as JSON. The default is a table in a terminal and CSV when piped.'
    )
    .action(async (target, options) => {
      if (options['--'].length) throw new Error(`Unexpected argument: ${options['--'][0]}`);
      const result = await extractFrames(target, resolveFrameRequest(options));
      process.stdout.write(
        formatFrameResult(result, { json: options.json, isTTY: process.stdout.isTTY })
      );
    });
}

export function formatFrameResult(
  result: FrameResult,
  options: { json?: boolean; isTTY?: boolean }
): string {
  if (options.json) return `${JSON.stringify(result, null, options.isTTY ? 2 : undefined)}\n`;
  if (!options.isTTY) {
    return `time,path\n${result.frames.map((frame) => `${frame.time},${escapeCsv(frame.path)}`).join('\n')}\n`;
  }
  const rows = [
    ['TIME', 'PATH'],
    ...result.frames.map((frame) => [String(frame.time), frame.path])
  ];
  const widths = [0, 1].map((index) =>
    rows.reduce((max, row) => Math.max(max, stringWidth(row[index])), 0)
  );
  const lines = rows.map((row) =>
    row.map((value, i) => value + ' '.repeat(widths[i] - stringWidth(value))).join('  ')
  );
  lines.splice(1, 0, widths.map((width) => '-'.repeat(width)).join('  '));
  return `Output directory: ${result.output_dir}\n\n${lines.join('\n')}\n`;
}

function escapeCsv(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}
