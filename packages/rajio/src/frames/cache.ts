import { lstat, mkdir, readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parse, TomlError } from 'smol-toml';
import { z } from 'zod';

import { formatMilliseconds, sha256File } from '../utils/fs.js';

const frameIndexSchema = z.object({
  source: z.string(),
  start: z.number(),
  end: z.number(),
  skip_frames: z.number().int().nonnegative(),
  frame_times: z.array(z.number()).nonempty(),
  frames: z.record(z.string(), z.string())
});

export type FrameIndex = z.infer<typeof frameIndexSchema>;

export async function mediaIdentity(mediaPath: string): Promise<string> {
  const info = await stat(mediaPath, { bigint: true });
  if (!info.isFile()) throw new Error(`Media must be a local file: ${mediaPath}`);
  return `${mediaPath}:${info.ino}:${info.size}:${info.mtimeNs}:${info.ctimeNs}`;
}

// The staging directory also serializes writers for this range across CLI processes.
export async function reserveStagingDir(framesDir: string, base: string): Promise<string> {
  await mkdir(framesDir, { recursive: true });
  const dir = path.join(framesDir, `.${base}.tmp`);
  for (let attempt = 0; ; attempt++) {
    try {
      await mkdir(dir);
      return dir;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      if (attempt >= 300) {
        throw new Error(
          `Frame extraction busy. If no extraction is running, remove ${dir} and retry.`
        );
      }
      await delay(100);
    }
  }
}

export async function resolveFrameDir(
  framesDir: string,
  base: string,
  source: string,
  start: number,
  end: number
): Promise<{ dir: string; frameIndex?: FrameIndex }> {
  const entries = await readdir(framesDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() || (entry.name !== base && !entry.name.startsWith(base + '-'))) {
      continue;
    }
    const dir = path.join(framesDir, entry.name);
    let frameIndex: FrameIndex;
    try {
      frameIndex = frameIndexSchema.parse(
        parse(await readFile(path.join(dir, 'frame.toml'), 'utf8'))
      );
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code === 'ENOENT' ||
        error instanceof TomlError ||
        error instanceof z.ZodError
      ) {
        continue;
      }
      throw error;
    }
    if (frameIndex.source === source && frameIndex.start === start && frameIndex.end === end) {
      return { dir, frameIndex };
    }
  }
  const taken = new Set(entries.map((entry) => entry.name));
  let name = base;
  for (let i = 1; taken.has(name); i++) name = base + suffix(i);
  return { dir: path.join(framesDir, name) };
}

export function frameName(frameIndex: FrameIndex, index: number): string {
  const time = frameIndex.frame_times[index];
  const milliseconds = formatMilliseconds(time).padStart(3, '0');
  return `frame-${milliseconds}-${String(index).padStart(3, '0')}.png`;
}

export async function validFrame(file: string, hash: string): Promise<boolean> {
  try {
    const info = await lstat(file);
    return info.isFile() && info.size > 0 && (await sha256File(file)) === hash;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

function suffix(index: number): string {
  return index === 0 ? '' : `-${String(index).padStart(2, '0')}`;
}
