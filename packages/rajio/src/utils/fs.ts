import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

export async function pathExists(filePath: string): Promise<boolean> {
  try {
    await stat(filePath);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return false;
    }
    throw error;
  }
}

export async function writeJson(filePath: string, value: unknown): Promise<void> {
  await writeFileAtomic(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

export async function writeFileAtomic(filePath: string, content: string): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = path.join(
    path.dirname(filePath),
    `.${path.basename(filePath)}.${process.pid}.tmp`
  );
  await writeFile(tempPath, content);
  await rename(tempPath, filePath);
}

export async function sha256File(filePath: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filePath)) {
    hash.update(chunk);
  }
  return hash.digest('hex');
}

export function toSessionRelative(sessionDir: string, targetPath: string): string {
  const relative = path.relative(sessionDir, targetPath);
  if (!relative.startsWith('..') && !path.isAbsolute(relative)) {
    return relative || '.';
  }
  return targetPath;
}

export function fromSessionRelative(sessionDir: string, value: string): string {
  return path.isAbsolute(value) ? value : path.join(sessionDir, value);
}

export function formatMilliseconds(value: number): string {
  return String(Math.round(value * 1000));
}

export function sanitizeFileStem(value: string): string {
  const sanitized = value
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  let stem = '';
  let bytes = 0;
  // Budget bytes, not characters, leaving room for extensions and atomic-write suffixes.
  for (const char of sanitized) {
    bytes += Buffer.byteLength(char, 'utf8');
    if (bytes > 120) {
      break;
    }
    stem += char;
  }
  return stem || 'subtitle';
}
