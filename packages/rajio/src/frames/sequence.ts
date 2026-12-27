import { readFile, rename, stat } from 'node:fs/promises';
import path from 'node:path';

import { execa } from 'execa';

import { frameName, type FrameIndex } from './cache.js';
import type { FrameRequest } from './extract.js';

function input(mediaPath: string, start: number) {
  return [
    '-nostdin',
    '-hide_banner',
    '-loglevel',
    'error',
    '-copyts',
    '-start_at_zero',
    '-ss',
    String(Math.max(0, Math.floor(start) - 1)),
    '-i',
    mediaPath
  ];
}

async function readStats(file: string) {
  const data = (await readFile(file, 'utf8')).trim();
  if (!data) return [];
  return data.split(/\r?\n/).map((line) => {
    const [index, pts, numerator, denominator] = line.split(/[ /]/).map(Number);
    const time = (pts * numerator) / denominator;
    if (!Number.isSafeInteger(index) || index < 0 || !Number.isFinite(time)) {
      throw new Error(`Invalid source frame data: ${line}`);
    }
    return { index, time };
  });
}

function statsArgs(file: string) {
  return [
    '-fps_mode',
    'passthrough',
    '-stats_enc_pre',
    file,
    '-stats_enc_pre_fmt',
    '{ni} {ptsi} {tbi}'
  ];
}

export async function indexFrames(
  ffmpegBin: string,
  mediaPath: string,
  staging: string,
  start: number,
  end: number,
  duration: number | undefined
) {
  const file = path.join(staging, 'timeline.txt');
  let until = Math.ceil(end) + 1;
  for (;;) {
    await execa(ffmpegBin, [
      ...input(mediaPath, start),
      '-map',
      '0:V:0',
      '-vf',
      `trim=start=${Math.floor(start)}:end=${until}`,
      ...statsArgs(file),
      '-f',
      'null',
      '-'
    ]);
    const rows = await readStats(file);
    const last = rows.at(-1);
    // An unusually long gap can put the next frame outside the initial window.
    if (duration && until < duration && (!last || last.time < end)) {
      until = Math.ceil(duration);
      continue;
    }
    const skip = rows.findIndex((row) => row.time >= start);
    if (skip === -1) {
      throw new Error(
        `No video frame was produced at requested time ${start} seconds: ${mediaPath}`
      );
    }
    const firstFrame = rows[0].index;
    const frameTimes = rows.map(({ index, time }, i) => {
      if (index !== firstFrame + i || (i && time < rows[i - 1].time)) {
        throw new Error(`Invalid source frame order at frame ${index}: ${mediaPath}`);
      }
      return time;
    });
    // Both passes trim at a whole second. Exclude any earlier frames so index 0
    // is the first presentation at or after the exact (possibly fractional) start.
    return { skip_frames: skip, frame_times: frameTimes.slice(skip) };
  }
}

function firstAtOrAfter(times: number[], time: number): number {
  let low = 0;
  let high = times.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (times[mid] < time) low = mid + 1;
    else high = mid;
  }
  return low;
}

export function resolveSamples(
  { frame_times: frameTimes, start, end }: FrameIndex,
  request: FrameRequest
): { time: number; index: number }[] {
  if (request.frameStep) {
    const samples = [];
    for (let i = 0; i < frameTimes.length && frameTimes[i] < end; i += request.frameStep) {
      samples.push({ time: frameTimes[i], index: i });
    }
    if (!samples.length) throw new Error(`No video frames in [${start}, ${end}).`);
    return samples;
  }
  return request.times.map((time) => {
    const offset = firstAtOrAfter(frameTimes, time);
    if (offset === frameTimes.length) {
      throw new Error(`No video frame was produced at requested time ${time} seconds.`);
    }
    return { time, index: offset };
  });
}

// Compress regularly spaced runs so dense repairs don't need one filter per frame.
function selectIndices(indices: number[]): string {
  const terms: string[] = [];
  for (let i = 0; i < indices.length;) {
    const first = indices[i++];
    if (i === indices.length) {
      terms.push(`eq(n,${first})`);
      break;
    }
    const stride = indices[i++] - first;
    while (i < indices.length && indices[i] - indices[i - 1] === stride) i++;
    terms.push(`between(n,${first},${indices[i - 1]})*not(mod(n-${first},${stride}))`);
  }
  return terms.join('+');
}

export async function extractSequence(
  ffmpegBin: string,
  mediaPath: string,
  frameIndex: FrameIndex,
  staging: string,
  missing: number[]
) {
  const from = Math.floor(frameIndex.start);
  const stats = path.join(staging, 'selected.txt');
  const selected = missing.map((index) => index + frameIndex.skip_frames);
  const filter = [
    `trim=start=${from}`,
    `select='${selectIndices(selected)}'`,
    "scale=w='max(1,round(iw*sar))':h=ih",
    'setsar=1'
  ];
  await execa(ffmpegBin, [
    ...input(mediaPath, from),
    '-map',
    '0:V:0',
    '-vf',
    filter.join(','),
    '-frames:v',
    String(missing.length),
    ...statsArgs(stats),
    path.join(staging, 'image-%d.png')
  ]);
  const actual = await readStats(stats);
  for (const [i, index] of missing.entries()) {
    const image = path.join(staging, `image-${i + 1}.png`);
    const time = frameIndex.frame_times[index];
    const info = await stat(image).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (!info?.isFile() || !info.size || actual[i]?.time !== time) {
      throw new Error(`Could not verify relative frame ${index} at ${time} seconds: ${mediaPath}`);
    }
    await rename(image, path.join(staging, frameName(frameIndex, index)));
  }
}
