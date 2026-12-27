import path from 'node:path';
import { mkdir, rename, rm, stat } from 'node:fs/promises';

import { stringify } from 'smol-toml';

import { Session } from '../session/index.js';
import { formatMilliseconds, sha256File, writeFileAtomic } from '../utils/fs.js';
import { readRuntimeConfig } from '../utils/env.js';
import { mediaDurationFromMetadata, probeMediaMetadata } from '../audio/index.js';
import {
  type FrameIndex,
  frameName,
  mediaIdentity,
  reserveStagingDir,
  resolveFrameDir,
  validFrame
} from './cache.js';
import { indexFrames, resolveSamples, extractSequence } from './sequence.js';

export interface FrameRequest {
  times: number[];
  frameStep?: number;
  start?: number;
  end?: number;
}

export interface FrameResult {
  output_dir: string;
  frames: { time: number; path: string }[];
}

export function resolveFrameRequest(options: {
  at?: number[];
  start?: number;
  end?: number;
  count?: number;
  interval?: string;
}): FrameRequest {
  const { at, start, end, count, interval } = options;
  if (at !== undefined) {
    if (start !== undefined || end !== undefined || count !== undefined || interval !== undefined) {
      throw new Error('--at cannot be combined with --start, --end, --count, or --interval.');
    }
    const times = [...new Set(at)];
    if (!times.length) {
      throw new Error('--at requires at least one time point.');
    }
    if (times.some((time) => !Number.isFinite(time) || time < 0)) {
      throw new Error('--at requires finite, non-negative seconds.');
    }
    return { times };
  }
  if (count !== undefined && interval !== undefined) {
    throw new Error('--count and --interval cannot be combined.');
  }
  if (start === undefined || end === undefined || (count === undefined && interval === undefined)) {
    throw new Error(
      'Provide --at or use --start and --end with exactly one of --count and --interval.'
    );
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) {
    throw new Error(
      '--start must be non-negative and --end must be finite and greater than --start.'
    );
  }
  if (interval !== undefined) {
    const step = interval.trim();
    if (/^\d+f$/.test(step)) {
      const frameStep = Number(step.slice(0, -1));
      if (Number.isSafeInteger(frameStep) && frameStep > 0) {
        return { start, end, frameStep, times: [] };
      }
    }
    if (/^(?:\d+(?:\.\d*)?|\.\d+)s?$/.test(step)) {
      const seconds = Number(step.replace(/s$/, ''));
      if (Number.isFinite(seconds) && seconds > 0) {
        return { start, end, times: intervalTimes(start, end, seconds) };
      }
    }
    throw new Error(
      '--interval requires positive seconds (0.5s) or a positive whole frame step (10f).'
    );
  }
  if (count === undefined || !Number.isSafeInteger(count) || count < 1) {
    throw new Error('--count must be a positive integer.');
  }
  return {
    times: Array.from({ length: count }, (_, i) => start + ((i + 0.5) * (end - start)) / count),
    start,
    end
  };
}

// Step in decimal units so 0.1 + 0.2 has the same cache key as an explicit 0.3.
function intervalTimes(start: number, end: number, seconds: number): number[] {
  const parts = [start, end, seconds].map((time) =>
    time.toLocaleString('en-US', { useGrouping: false, maximumSignificantDigits: 21 }).split('.')
  );
  const digits = Math.max(...parts.map(([, fraction]) => fraction?.length ?? 0));
  const [first, limit, step] = parts.map(([whole, fraction = '']) =>
    BigInt(whole + fraction.padEnd(digits, '0'))
  );
  const times: number[] = [];
  for (let point = first; point < limit; point += step) {
    const time = Number(`${point}e-${digits}`);
    if (time >= end) break;
    if (time === times.at(-1)) throw new Error('--interval is too small for this time range.');
    times.push(time);
  }
  return times;
}

export async function extractFrames(target: string, request: FrameRequest): Promise<FrameResult> {
  const absoluteTarget = path.resolve(target);
  const targetStat = await stat(absoluteTarget);
  let root = path.dirname(absoluteTarget);
  let mediaPath = absoluteTarget;
  if (targetStat.isDirectory() || path.basename(absoluteTarget) === 'session.toml') {
    root = targetStat.isDirectory() ? absoluteTarget : root;
    const sessionPath = path.join(root, 'session.toml');
    if (!(await stat(sessionPath).catch(() => undefined))?.isFile()) {
      throw new Error(`An existing session.toml is required: ${root}`);
    }
    const session = await Session.load(sessionPath);
    mediaPath = session.mediaPath;
  } else if (/\.(md|markdown)$/i.test(absoluteTarget)) {
    throw new Error(
      'frames accepts an existing session directory, session.toml, or local video file.'
    );
  }
  const source = await mediaIdentity(mediaPath);

  const runtime = await readRuntimeConfig({ cwd: process.cwd(), sessionDir: root });
  let metadata: unknown;
  try {
    metadata = await probeMediaMetadata(runtime.ffprobeBin, mediaPath);
  } catch (error) {
    throw new Error(`Could not probe media ${mediaPath}: ${errorMessage(error)}`);
  }
  const streams = isRecord(metadata) && Array.isArray(metadata.streams) ? metadata.streams : [];
  const video = streams.find((stream: unknown) => {
    if (!isRecord(stream) || stream.codec_type !== 'video') return false;
    const disposition = isRecord(stream.disposition) ? stream.disposition : {};
    return !disposition.attached_pic && !disposition.timed_thumbnails && !disposition.still_image;
  });
  if (!video) {
    throw new Error(`No usable video stream (excluding cover art and thumbnails): ${mediaPath}`);
  }
  const duration = mediaDurationFromMetadata(metadata);
  if (duration !== undefined) {
    const outside = request.times.find((time) => time >= duration);
    if (outside !== undefined) {
      throw new Error(
        `Requested time ${outside} seconds must be less than media duration ${duration}.`
      );
    }
    if (request.end !== undefined && request.end > duration) {
      throw new Error(`--end must not exceed media duration ${duration} seconds.`);
    }
  }

  const framesDir = path.join(root, 'frames');
  const start = request.start ?? request.times.reduce((a, b) => Math.min(a, b));
  const end = request.end ?? request.times.reduce((a, b) => Math.max(a, b));
  const base =
    start === end
      ? `frame-${formatMilliseconds(start)}`
      : `frame-${formatMilliseconds(start)}-${formatMilliseconds(end)}`;
  const staging = await reserveStagingDir(framesDir, base);
  let failure: unknown;
  try {
    const { dir, frameIndex: existing } = await resolveFrameDir(
      framesDir,
      base,
      source,
      start,
      end
    );
    const frameIndex: FrameIndex = existing ?? {
      source,
      start,
      end,
      frames: {},
      ...(await indexFrames(runtime.ffmpegBin, mediaPath, staging, start, end, duration))
    };
    const samples = resolveSamples(frameIndex, request);
    const frames = samples.map(({ time, index }) => ({
      time,
      path: path.join(dir, frameName(frameIndex, index))
    }));
    const missing: number[] = [];
    for (const index of new Set(samples.map((sample) => sample.index))) {
      const hash = frameIndex.frames[index];
      if (!hash || !(await validFrame(path.join(dir, frameName(frameIndex, index)), hash)))
        missing.push(index);
    }

    if (missing.length) {
      missing.sort((a, b) => a - b);
      await extractSequence(runtime.ffmpegBin, mediaPath, frameIndex, staging, missing);
      for (const index of missing) {
        frameIndex.frames[index] = await sha256File(
          path.join(staging, frameName(frameIndex, index))
        );
      }
    }
    if (source !== (await mediaIdentity(mediaPath))) {
      throw new Error(`Media changed during extraction: ${mediaPath}`);
    }
    if (missing.length) {
      await writeFileAtomic(path.join(staging, 'frame.toml'), stringify(frameIndex));
      if (!existing) await mkdir(dir);
      for (const name of [...missing.map((index) => frameName(frameIndex, index)), 'frame.toml']) {
        await rename(path.join(staging, name), path.join(dir, name));
      }
    }
    return { output_dir: dir, frames };
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    try {
      await rm(staging, { recursive: true, force: true });
    } catch (cleanupError) {
      const original = failure ? `${errorMessage(failure)}\n` : '';
      throw new Error(
        `${original}Could not remove staging directory ${staging}: ${errorMessage(cleanupError)}`
      );
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
