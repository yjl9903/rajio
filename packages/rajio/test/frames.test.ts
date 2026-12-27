import * as fs from 'node:fs/promises';
import path from 'node:path';
import { breadc } from 'breadc';
import { execa } from 'execa';
import { parse } from 'smol-toml';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { frameName } from '../src/frames/cache.js';
import { formatFrameResult, registerFrameCommands } from '../src/frames/commands.js';
import { extractFrames, resolveFrameRequest } from '../src/frames/extract.js';
import { Session } from '../src/session/index.js';
import { preparedSession, tempDir } from './helpers.js';

vi.mock('execa', () => ({ execa: vi.fn() }));
vi.mock('node:fs/promises', async (original) => {
  const actual = await original<typeof fs>();
  return { ...actual, rm: vi.fn(actual.rm) };
});

const metadata = { streams: [{ codec_type: 'video' }], format: { duration: '4' } };
const run = vi.mocked(execa);

let timeline: number[];
let encoded: number[];

beforeEach(() => {
  timeline = Array.from({ length: 400 }, (_, i) => i * 10);
  encoded = [];
  run.mockReset();
  run.mockImplementation((async (_bin: string, args: string[]) => {
    if (args.includes('-show_streams')) return { stdout: JSON.stringify(metadata) };
    const stats = args[args.indexOf('-stats_enc_pre') + 1];
    const filter = args[args.indexOf('-vf') + 1];
    const start = Number(filter.match(/trim=start=(\d+)/)![1]);
    let rows = timeline.map((ms, index) => ({ ms, index })).filter(({ ms }) => ms >= start * 1000);
    if (args.includes('-frames:v')) {
      const selected = new Set<number>();
      for (const match of filter.matchAll(
        /eq\(n,(\d+)\)|between\(n,(\d+),(\d+)\)\*not\(mod\(n-\d+,(\d+)\)\)/g
      )) {
        if (match[1]) selected.add(Number(match[1]));
        else
          for (let i = Number(match[2]); i <= Number(match[3]); i += Number(match[4]))
            selected.add(i);
      }
      rows = rows.filter((_, i) => selected.has(i));
      for (const [i, { ms }] of rows.entries()) {
        encoded.push(ms / 1000);
        await fs.writeFile(args.at(-1)!.replace('%d', String(i + 1)), 'PNG fixture');
      }
    }
    await fs.writeFile(stats, rows.map(({ index, ms }) => `${index} ${ms} 1/1000`).join('\n'));
    return { stdout: '', stderr: '' };
  }) as unknown as typeof execa);
});
afterEach(() => vi.restoreAllMocks());

function app() {
  const app = breadc('rajio-test');
  registerFrameCommands(app);
  return app;
}

async function media() {
  const dir = await tempDir();
  const file = path.join(dir, 'video.mp4');
  await fs.writeFile(file, 'video fixture');
  return { dir, file };
}

describe('frame requests', () => {
  it('preserves point order, deduplicates, and samples subinterval midpoints', () => {
    expect(resolveFrameRequest({ at: [2, 0, 2, 1.23] })).toEqual({ times: [2, 0, 1.23] });
    expect(resolveFrameRequest({ start: 120, end: 150, count: 6 })).toEqual({
      times: [122.5, 127.5, 132.5, 137.5, 142.5, 147.5],
      start: 120,
      end: 150
    });
    expect(resolveFrameRequest({ start: 0, end: 4, count: 1 }).times).toEqual([2]);
  });

  it('supports more than 24 points, midpoints and fixed-interval samples', () => {
    const at = Array.from({ length: 30 }, (_, i) => i);
    expect(resolveFrameRequest({ at }).times).toEqual(at);
    expect(resolveFrameRequest({ start: 0, end: 30, count: 30 }).times).toEqual(
      at.map((t) => t + 0.5)
    );
    expect(resolveFrameRequest({ start: 0, end: 30, interval: '1' }).times).toEqual(at);
  });

  it('steps from the inclusive start and stops before the exclusive end', () => {
    expect(resolveFrameRequest({ start: 0.1, end: 0.7, interval: '0.2s' })).toEqual({
      start: 0.1,
      end: 0.7,
      times: [0.1, 0.3, 0.5]
    });
    expect(resolveFrameRequest({ start: 1, end: 2, interval: '5s' }).times).toEqual([1]);
    expect(resolveFrameRequest({ start: 0, end: 0.9, interval: '.4s' }).times).toEqual([
      0, 0.4, 0.8
    ]);
  });

  it.each([
    {},
    { at: [] },
    { at: [-1] },
    { at: [Infinity] },
    { at: [NaN] },
    { at: [1], start: 0 },
    { at: [1], end: 2 },
    { at: [1], count: 2 },
    { start: 0, end: 1 },
    { start: -1, end: 1, count: 1 },
    { start: 1, end: 1, count: 1 },
    { start: 0, end: Infinity, count: 1 },
    { start: 0, end: 4, count: 0 },
    { start: 0, end: 4, count: 1.5 },
    { at: [0], interval: '1f' },
    { start: 0, end: 4, count: 1, interval: '2s' },
    { start: 0, interval: '1s' },
    { end: 4, interval: '1f' },
    ...['', '0', '0s', '0f', '1.5f', '1e2s', 'NaN', '-1', '10ms', 's'].map((interval) => ({
      start: 0,
      end: 4,
      interval
    }))
  ])('rejects invalid requests %j', (options) => {
    expect(() => resolveFrameRequest(options)).toThrow();
  });

  it.each(['', ' ', '1,', ',1', '1,,2', '0x10', '1e2', 'NaN', 'Infinity', '-1', '00:01'])(
    'rejects non-decimal --at %j before probing',
    async (at) => {
      await expect(app().run(['frames', '/missing', '--at', at])).rejects.toThrow();
      expect(run).not.toHaveBeenCalled();
    }
  );

  it('rejects unsupported flags and passthrough arguments', async () => {
    for (const args of [
      ['--output-dir', '/tmp'],
      ['--media', '/tmp/video'],
      ['--', 'extra']
    ]) {
      await expect(app().run(['frames', '/missing', '--at', '0', ...args])).rejects.toThrow();
    }
    expect(run).not.toHaveBeenCalled();
  });
});

describe('frame extraction', () => {
  it('rounds actual milliseconds and preserves digits beyond the minimum width', () => {
    const index = {
      source: 'video',
      start: 0,
      end: 2000,
      skip_frames: 0,
      frame_times: [1 / 30, ...Array(999).fill(1), 1234.567],
      frames: {}
    };
    expect(frameName(index, 0)).toBe('frame-033-000.png');
    expect(frameName(index, 1000)).toBe('frame-1234567-1000.png');
  });

  it('names images by source time and relative frame number, ignoring adjacent session files', async () => {
    const { dir, file } = await media();
    await fs.writeFile(path.join(dir, 'session.toml'), 'invalid session');
    timeline = Array.from({ length: 100 }, (_, i) => i * 40);
    const first = await extractFrames(file, { times: [1.23, 0] });
    const second = await extractFrames(file, { times: [0] });
    expect(first.output_dir).toBe(path.join(dir, 'frames', 'frame-0-1230'));
    expect(second.output_dir).toBe(path.join(dir, 'frames', 'frame-0'));
    expect(first.frames).toEqual([
      { time: 1.23, path: path.join(first.output_dir, 'frame-1240-031.png') },
      { time: 0, path: path.join(first.output_dir, 'frame-000-000.png') }
    ]);
    expect(await fs.readFile(path.join(dir, 'session.toml'), 'utf8')).toBe('invalid session');
    expect(run).toHaveBeenCalledWith(
      expect.any(String),
      expect.arrayContaining(['-map', '0:V:0', '-fps_mode', 'passthrough', '-frames:v', '2'])
    );
  });

  it('extracts each midpoint only once across concurrent calls for the same range', async () => {
    vi.useRealTimers();
    const { dir, file } = await media();
    const request = resolveFrameRequest({ start: 1, end: 3, count: 2 });
    const [first, second] = await Promise.all([
      extractFrames(file, request),
      extractFrames(file, request)
    ]);
    expect(second).toEqual(first);
    expect(first.output_dir).toBe(path.join(dir, 'frames', 'frame-1000-3000'));
    expect(await fs.readdir(first.output_dir)).toEqual([
      'frame-1500-050.png',
      'frame-2500-150.png',
      'frame.toml'
    ]);
    const index = parse(await fs.readFile(path.join(first.output_dir, 'frame.toml'), 'utf8'));
    expect(index).toMatchObject({
      start: 1,
      end: 3,
      skip_frames: 0,
      frame_times: expect.arrayContaining([1, 1.5, 2.5]),
      frames: { 50: expect.stringMatching(/^[a-f0-9]{64}$/), 150: expect.any(String) }
    });
    expect(encoded).toEqual([1.5, 2.5]);
  });

  it('reuses shared midpoints when count changes and returns only the requested frames', async () => {
    const { file } = await media();
    const request = (count: number) => resolveFrameRequest({ start: 0, end: 3, count });
    const first = await extractFrames(file, request(1));
    const second = await extractFrames(file, request(3));
    expect(second.output_dir).toBe(first.output_dir);
    expect(second.frames[1]).toEqual(first.frames[0]);
    expect(await extractFrames(file, request(1))).toEqual(first);
    expect(encoded).toEqual([1.5, 0.5, 2.5]);
  });

  it('samples by decoded frame index and reuses the timeline and PNGs for different steps', async () => {
    const { file } = await media();
    timeline = [0, 50, 200, 1000, 1040, 1200, 1280, 2000];
    const request = (interval: string) => resolveFrameRequest({ start: 1, end: 2, interval });
    const first = await extractFrames(file, request('2f'));
    expect(first.frames.map((f) => f.time)).toEqual([1, 1.2]);
    expect(first.frames.map((f) => path.basename(f.path))).toEqual([
      'frame-1000-000.png',
      'frame-1200-002.png'
    ]);
    const byTime = await extractFrames(file, { start: 1, end: 2, times: [1.11, 1.19, 1.2] });
    expect(byTime.frames.map((f) => f.path)).toEqual(Array(3).fill(first.frames[1].path));
    expect(encoded).toEqual([1, 1.2]);
    const all = await extractFrames(file, request('1f'));
    expect(all.frames.map((f) => f.time)).toEqual([1, 1.04, 1.2, 1.28]);
    expect(all.frames[2]).toEqual(first.frames[1]);
    expect(await extractFrames(file, request('1f'))).toEqual(all);
    expect(encoded).toEqual([1, 1.2, 1.04, 1.28]);
  });

  it('starts at the first frame after a fractional range start and counts skipped frames', async () => {
    const { file } = await media();
    timeline = [0, 1000, 1040, 1080, 1200, 1240, 1500];
    const result = await extractFrames(
      file,
      resolveFrameRequest({ start: 1.05, end: 1.5, interval: '2f' })
    );
    expect(result.frames.map((f) => path.basename(f.path))).toEqual([
      'frame-1080-000.png',
      'frame-1240-002.png'
    ]);
    const byTime = await extractFrames(file, resolveFrameRequest({ at: [1.5, 1.05, 1.24] }));
    expect(byTime.frames[2].path).toBe(result.frames[1].path);
    expect(encoded).toEqual([1.08, 1.24, 1.5]);
  });

  it('distinguishes different source frames even with identical presentation timestamps', async () => {
    const { file } = await media();
    timeline = [0, 40, 40, 90];
    const result = await extractFrames(
      file,
      resolveFrameRequest({ start: 0, end: 0.09, interval: '1f' })
    );
    expect(result.frames.map((f) => path.basename(f.path))).toEqual([
      'frame-000-000.png',
      'frame-040-001.png',
      'frame-040-002.png'
    ]);
  });

  it('reuses matching midpoints for time intervals within the same range', async () => {
    const { file } = await media();
    await extractFrames(file, resolveFrameRequest({ start: 0, end: 2, count: 2 }));
    const result = await extractFrames(
      file,
      resolveFrameRequest({ start: 0, end: 2, interval: '0.5s' })
    );
    expect(result.frames.map((f) => f.time)).toEqual([0, 0.5, 1, 1.5]);
    expect(encoded).toEqual([0.5, 1.5, 0, 1]);
  });

  it('repairs only missing or damaged images', async () => {
    const { file } = await media();
    const request = { times: [2, 0, 1, 3] };
    const first = await extractFrames(file, request);
    await fs.unlink(first.frames[0].path);
    await fs.writeFile(first.frames[1].path, 'corrupt');
    await fs.writeFile(first.frames[2].path, '');
    encoded = [];
    expect(await extractFrames(file, request)).toEqual(first);
    expect(encoded).toEqual([0, 1, 2]);
    expect(await extractFrames(file, request)).toEqual(first);
    expect(encoded).toEqual([0, 1, 2]);
  });

  it('isolates unindexed directories, different videos, changed sources and exact time ranges', async () => {
    const { file, dir } = await media();
    const base = path.join(dir, 'frames', 'frame-1000');
    await fs.mkdir(base, { recursive: true });
    await fs.writeFile(path.join(base, 'frame-1000.png'), 'existing');
    const other = path.join(dir, 'other.mp4');
    await fs.copyFile(file, other);
    const request = { times: [1] };
    const first = await extractFrames(file, request);
    expect(first.output_dir).toBe(base + '-01');
    expect((await extractFrames(other, request)).output_dir).toBe(base + '-02');
    expect((await extractFrames(file, { times: [1.0001] })).output_dir).toBe(base + '-03');
    expect(await extractFrames(file, request)).toEqual(first);
    await fs.writeFile(file, 'modified video');
    expect((await extractFrames(file, request)).output_dir).toBe(base + '-04');
    expect(encoded).toEqual([1, 1, 1.01, 1]);
    expect(await fs.readFile(path.join(base, 'frame-1000.png'), 'utf8')).toBe('existing');
  });

  it('preserves invalid TOML and reuses the next valid frame directory', async () => {
    const { dir, file } = await media();
    const base = path.join(dir, 'frames', 'frame-0');
    await fs.mkdir(base, { recursive: true });
    await fs.writeFile(path.join(base, 'frame.toml'), '[invalid');
    const first = await extractFrames(file, { times: [0] });
    expect(first.output_dir).toBe(base + '-01');
    expect(await extractFrames(file, { times: [0] })).toEqual(first);
    expect(await fs.readFile(path.join(base, 'frame.toml'), 'utf8')).toBe('[invalid');
    expect(encoded).toEqual([0]);
  });

  it('shares one PNG across different requests for the same source frame', async () => {
    const { file } = await media();
    const times = [1.2345, 1.235, 1.2351];
    const result = await extractFrames(file, { times });
    expect(result.frames.map(({ time }) => time)).toEqual(times);
    expect(result.frames.map((frame) => path.basename(frame.path))).toEqual([
      'frame-1240-000.png',
      'frame-1240-000.png',
      'frame-1240-000.png'
    ]);
    const reversed = await extractFrames(file, { times: times.toReversed() });
    expect(reversed.frames).toEqual(result.frames.toReversed());
    expect(encoded).toEqual([1.24]);
  });

  it('does not create a standalone session and supports decimal submicrosecond requests', async () => {
    const { dir, file } = await media();
    const result = await extractFrames(file, { times: [0.0000001] });
    expect(await fs.readdir(dir)).toEqual(['frames', 'video.mp4']);
    expect(result.frames[0].time).toBe(0.0000001);
    expect(encoded).toEqual([0.01]);
  });

  it('loads session media without changing saved state, hashes or workflow stages', async () => {
    const dir = await preparedSession('translation_work', {});
    const session = await Session.load(dir);
    session.state.input.media_sha256 = 'stale-hash';
    const external = await media();
    session.state.input.media = external.file;
    await session.save();
    const before = await fs.readFile(session.path, 'utf8');
    for (const target of [dir, session.path]) {
      const result = await extractFrames(target, { times: [0] });
      expect(path.dirname(result.output_dir)).toBe(path.join(dir, 'frames'));
      expect(run).toHaveBeenCalledWith(
        expect.any(String),
        expect.arrayContaining(['-i', external.file])
      );
    }
    expect(await fs.readFile(session.path, 'utf8')).toBe(before);
    await session.clean();
    expect(await fs.readdir(path.join(dir, 'frames'))).toEqual(['frame-0']);
    expect(encoded).toEqual([0]);
  });

  it('requires an existing compatible session; rejects descriptions and missing input', async () => {
    const { dir, file } = await media();
    await expect(extractFrames(dir, { times: [0] })).rejects.toThrow('existing session.toml');
    await fs.writeFile(path.join(dir, 'description.md'), 'notes');
    await expect(extractFrames(path.join(dir, 'description.md'), { times: [0] })).rejects.toThrow(
      'frames accepts'
    );
    const session = await Session.loadOrCreate(file);
    await fs.writeFile(
      session.path,
      (await fs.readFile(session.path, 'utf8')).replace(
        /rajio_version = "[^"]+"/,
        'rajio_version = "old"'
      )
    );
    await expect(extractFrames(dir, { times: [0] })).rejects.toThrow('version');
    await expect(extractFrames(path.join(dir, 'missing.mp4'), { times: [0] })).rejects.toThrow();
    expect(run).not.toHaveBeenCalled();
  });

  it.each(
    [
      [],
      [{ codec_type: 'audio' }],
      [{ codec_type: 'video', disposition: { attached_pic: 1 } }],
      [{ codec_type: 'video', disposition: { timed_thumbnails: 1 } }]
    ].map((streams) => ({ streams }))
  )('rejects missing video before creating a batch: %j', async ({ streams }) => {
    const { dir, file } = await media();
    run.mockResolvedValueOnce({ stdout: JSON.stringify({ streams }) } as never);
    await expect(extractFrames(file, { times: [0] })).rejects.toThrow('No usable video');
    expect(await fs.readdir(dir)).toEqual(['video.mp4']);
  });

  it('rejects known out-of-range times and endpoints before creating a batch', async () => {
    const { dir, file } = await media();
    await expect(extractFrames(file, { times: [4] })).rejects.toThrow('Requested time 4');
    await expect(extractFrames(file, { times: [2.5], end: 5 })).rejects.toThrow('--end');
    expect(await fs.readdir(dir)).toEqual(['video.mp4']);
  });

  it('allows unknown duration instead of treating it as zero', async () => {
    const { file } = await media();
    run.mockResolvedValueOnce({ stdout: JSON.stringify({ streams: metadata.streams }) } as never);
    timeline = [0, 100000];
    expect((await extractFrames(file, { times: [100] })).frames[0].time).toBe(100);
  });

  it.each(['missing', 'empty', 'error'])(
    'preserves the cached range when a new frame is %s',
    async (failure) => {
      const { dir, file } = await media();
      const previous = await extractFrames(file, { times: [0, 3.99] });
      const before = await fs.readdir(previous.output_dir);
      run.mockResolvedValueOnce({ stdout: JSON.stringify(metadata) } as never);
      run.mockImplementationOnce((async (_bin: string, args: string[]) => {
        await fs.writeFile(
          args[args.indexOf('-stats_enc_pre') + 1],
          '100 1000 1/1000\n200 2000 1/1000\n'
        );
        await fs.writeFile(args.at(-1)!.replace('%d', '1'), 'first frame');
        if (failure === 'error') throw new Error('decode failed');
        if (failure === 'empty') await fs.writeFile(args.at(-1)!.replace('%d', '2'), '');
        return { stdout: '' };
      }) as unknown as typeof execa);
      const stdout = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
      await expect(app().run(['frames', file, '--at', '0,1,2,3.99', '--json'])).rejects.toThrow(
        failure === 'error' ? 'decode failed' : 'relative frame 200'
      );
      expect(stdout).not.toHaveBeenCalled();
      expect(await fs.readdir(path.join(dir, 'frames'))).toEqual([
        path.basename(previous.output_dir)
      ]);
      expect(await fs.readdir(previous.output_dir)).toEqual(before);
      expect(await extractFrames(file, { times: [0, 3.99] })).toEqual(previous);
      expect(encoded).toEqual([0, 3.99]);
    }
  );

  it('reports original failure and an unsuccessful cleanup with its path', async () => {
    const { file } = await media();
    run.mockResolvedValueOnce({ stdout: JSON.stringify(metadata) } as never);
    run.mockRejectedValueOnce(new Error('decode failure'));
    vi.mocked(fs.rm).mockRejectedValueOnce(new Error('permission denied'));
    await expect(extractFrames(file, { times: [1.5] })).rejects.toThrow(
      /decode failure[\s\S]*Could not remove staging directory .*frame-.*permission denied/
    );
  });

  it('reports missing tools without a success result', async () => {
    const { file } = await media();
    run.mockRejectedValueOnce(new Error('spawn ffprobe ENOENT'));
    await expect(extractFrames(file, { times: [0] })).rejects.toThrow('Could not probe media');
    run.mockResolvedValueOnce({ stdout: JSON.stringify(metadata) } as never);
    run.mockRejectedValueOnce(new Error('spawn ffmpeg ENOENT'));
    await expect(extractFrames(file, { times: [0] })).rejects.toThrow('spawn ffmpeg ENOENT');
  });

  it('fails when the fixed output directory cannot be created, without falling back', async () => {
    const { dir, file } = await media();
    await fs.writeFile(path.join(dir, 'frames'), 'occupied');
    await expect(extractFrames(file, { times: [0] })).rejects.toThrow();
    expect(run).toHaveBeenCalledTimes(1);
    expect(await fs.readFile(path.join(dir, 'frames'), 'utf8')).toBe('occupied');
  });

  it('loads binary overrides from the media parent .env without requiring credentials', async () => {
    const { dir, file } = await media();
    await fs.writeFile(
      path.join(dir, '.env'),
      'FFMPEG_PATH=/custom/ffmpeg\nFFPROBE_PATH=/custom/ffprobe\n'
    );
    const result = await extractFrames(file, { times: [0] });
    expect(result.frames).toHaveLength(1);
    expect(run.mock.calls.map((call) => call[0])).toEqual([
      '/custom/ffprobe',
      '/custom/ffmpeg',
      '/custom/ffmpeg'
    ]);
  });
});

describe('frame output', () => {
  const result = {
    output_dir: '/work/frames/frame-0-1235',
    frames: [
      { time: 1.234567, path: '/work/frames/frame-0-1235/frame-1240-031.png' },
      { time: 0, path: '/work/a,"b\nc.png' }
    ]
  };

  it('uses compact or pretty JSON in preference to TTY with only the agreed fields', () => {
    expect(formatFrameResult(result, { json: true })).toBe(JSON.stringify(result) + '\n');
    expect(formatFrameResult(result, { json: true, isTTY: true })).toBe(
      JSON.stringify(result, null, 2) + '\n'
    );
  });

  it('prints CSV with fixed columns, exact times and escaped paths', () => {
    expect(formatFrameResult(result, {})).toBe(
      'time,path\n1.234567,/work/frames/frame-0-1235/frame-1240-031.png\n0,"/work/a,""b\nc.png"\n'
    );
  });

  it('prints a full-width TTY table and directory', () => {
    const output = formatFrameResult({ ...result, frames: [result.frames[0]] }, { isTTY: true });
    expect(output).toContain('Output directory: /work/frames/frame-0-1235\n\nTIME');
    expect(output).toContain('1.234567  /work/frames/frame-0-1235/frame-1240-031.png');
    expect(output.endsWith('\n')).toBe(true);
  });

  it.each([
    ['--at', '2,0,2'],
    ['--start', '0', '--end', '4', '--count', '2'],
    ['--start', '0', '--end', '4', '--interval', '1.5s']
  ])('prints one complete JSON result for %j', async (...args) => {
    const { file } = await media();
    const stdout = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    await app().run(['frames', file, ...args, '--json']);
    expect(stdout).toHaveBeenCalledTimes(1);
    const output = JSON.parse(String(stdout.mock.calls[0][0]));
    expect(Object.keys(output)).toEqual(['output_dir', 'frames']);
    expect(output.frames.map((frame: { time: number }) => frame.time)).toEqual(
      args[0] === '--at' ? [2, 0] : args.includes('--interval') ? [0, 1.5, 3] : [1, 3]
    );
    expect(Object.keys(output.frames[0])).toEqual(['time', 'path']);
  });
});
