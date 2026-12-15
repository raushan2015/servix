// Author: RAUSHAN KUMAR CHAUDHARY
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { basename, resolve } from 'node:path';
import { stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { sha256 } from './integrity.js';
import type {
  LogicalWorkloadInput,
  PlannedPartitionSpec,
  PartialArtifactInput,
} from './adapter.types.js';
import { ApplicationAdapter } from './application-adapter.js';

const run = promisify(execFile);
const limits = { timeout: 30000, maxBuffer: 4 * 1024 ** 2 };
const metadata = z
  .object({
    codec: z.string().min(1),
    container: z.string().min(1),
    timebase: z.string().regex(/^[1-9]\d*\/[1-9]\d*$/),
    width: z.int().positive().optional(),
    height: z.int().positive().optional(),
    pixelFormat: z.string().min(1).optional(),
    audioCodec: z.string().min(1).optional(),
    sampleRate: z.int().positive().optional(),
    channels: z.int().positive().optional(),
    startSec: z.number().nonnegative(),
    durationSec: z.number().positive(),
    keyframeAligned: z.boolean(),
  })
  .refine(
    (s) =>
      (s.width && s.height && s.pixelFormat) ||
      (!s.width && !s.height && !s.pixelFormat && s.sampleRate),
    'Incomplete audio/video metadata',
  );
const segment = metadata.safeExtend({
  path: z.string().regex(/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/),
  sha256: z.hash('sha256').optional(),
  bytes: z.int().positive().optional(),
});
type Metadata = z.infer<typeof metadata>;
const schema = z.object({
  segments: z.array(segment).min(1),
  reencodeToUniform: z.boolean().default(false),
  uniformTarget: metadata.optional(),
});
type MediaInput = z.infer<typeof schema>;
const produced = segment.safeExtend({ sha256: z.hash('sha256'), bytes: z.int().positive() });
const partial = z.object({
  start: z.int().nonnegative(),
  end: z.int().positive(),
  segments: z.array(produced).min(1),
});
type MediaPartial = z.infer<typeof partial>;
type MediaOutput = { segments: MediaPartial['segments']; durationSec: number };

const attributes = [
  'codec',
  'container',
  'timebase',
  'width',
  'height',
  'pixelFormat',
  'audioCodec',
  'sampleRate',
  'channels',
] as const;
function checkSequence(segments: Metadata[]) {
  let cursor = segments[0].startSec;
  for (const s of segments) {
    if (!s.keyframeAligned) throw new Error('Segment is not keyframe aligned');
    const mismatch = attributes.find((k) => s[k] !== segments[0][k]);
    if (mismatch) throw new Error('Incompatible segment ' + mismatch);
    if (Math.abs(s.startSec - cursor) > 1e-6) throw new Error('Segment timestamp gap or overlap');
    cursor += s.durationSec;
  }
}
function parse(spec: LogicalWorkloadInput) {
  const input = schema.parse(spec.input);
  if (!input.reencodeToUniform) checkSequence(input.segments);
  if (spec.operation === 'audio_extract_segments' && input.segments.some((s) => !s.sampleRate))
    throw new Error('No declared audio stream');
  return input;
}

/** Each path denotes a materialized segment inside the worker workspace. */
export function buildFfmpegSegmentCommands(
  spec: LogicalWorkloadInput,
  workspaceDir: string,
  firstIndex = 0,
  inputDir = workspaceDir,
) {
  const { segments, reencodeToUniform, uniformTarget } = parse(spec);
  const first = uniformTarget ?? segments[0];
  return segments.map((s, i) => {
    const args = [
      '-nostdin',
      '-v',
      'error',
      '-n',
      '-protocol_whitelist',
      'file',
      '-i',
      resolve(inputDir, s.path),
    ];
    if (spec.operation === 'audio_extract_segments') {
      args.push(
        '-vn',
        '-c:a',
        'pcm_s16le',
        '-ar',
        String(first.sampleRate),
        '-ac',
        String(first.channels ?? 2),
      );
    } else if (spec.operation === 'concat_verify' && !reencodeToUniform) {
      args.push('-c', 'copy');
    } else if (spec.operation === 'transcode_segments' || spec.operation === 'concat_verify') {
      if (first.width) {
        args.push(
          '-vf',
          'scale=' + first.width + ':' + first.height + ',format=yuv420p,setpts=PTS-STARTPTS',
          '-c:v',
          'ffv1',
          '-g',
          '1',
        );
      } else args.push('-vn');
      if (first.sampleRate)
        args.push(
          '-af',
          'asetpts=PTS-STARTPTS',
          '-c:a',
          'pcm_s16le',
          '-ar',
          String(first.sampleRate),
          '-ac',
          String(first.channels ?? 2),
        );
      else args.push('-an');
    } else throw new Error('Unknown media operation');
    return [
      ...args,
      '-fflags',
      '+bitexact',
      resolve(workspaceDir, 'segment-' + (firstIndex + i) + '.mkv'),
    ];
  });
}

export async function probeMediaCompatibilityWithFfprobe(file: string): Promise<Metadata> {
  const { stdout } = await run(
    'ffprobe',
    [
      '-v',
      'error',
      '-protocol_whitelist',
      'file',
      '-read_intervals',
      '%+#32',
      '-show_streams',
      '-show_format',
      '-show_frames',
      '-show_entries',
      'frame=media_type,key_frame',
      '-of',
      'json',
      resolve(file),
    ],
    limits,
  );
  const probe = z
    .object({
      streams: z.array(
        z.object({
          codec_type: z.string(),
          codec_name: z.string(),
          time_base: z.string(),
          width: z.number().optional(),
          height: z.number().optional(),
          pix_fmt: z.string().optional(),
          sample_rate: z.string().optional(),
          channels: z.number().optional(),
        }),
      ),
      format: z.object({
        format_name: z.string(),
        duration: z.string(),
        start_time: z.string().optional(),
      }),
      frames: z.array(z.object({ media_type: z.string(), key_frame: z.number() })),
    })
    .parse(JSON.parse(stdout));
  const video = probe.streams.find((s) => s.codec_type === 'video'),
    audio = probe.streams.find((s) => s.codec_type === 'audio');
  const main = video ?? audio;
  if (!main) throw new Error('No media stream');
  return metadata.parse({
    codec: main.codec_name,
    timebase: main.time_base,
    container: probe.format.format_name,
    ...(video ? { width: video.width, height: video.height, pixelFormat: video.pix_fmt } : {}),
    ...(audio
      ? {
          audioCodec: audio.codec_name,
          sampleRate: Number(audio.sample_rate),
          channels: audio.channels,
        }
      : {}),
    startSec: Number(probe.format.start_time ?? 0),
    durationSec: Number(probe.format.duration),
    keyframeAligned: !video || probe.frames.find((f) => f.media_type === 'video')?.key_frame === 1,
  });
}

export async function verifyConcatenatedMedia(
  file: string,
  expected: Metadata & { sha256?: string },
  toleranceSec = 0.05,
) {
  try {
    const actual = await probeMediaCompatibilityWithFfprobe(file);
    if (
      !Number.isFinite(toleranceSec) ||
      toleranceSec < 0 ||
      !actual.keyframeAligned ||
      attributes.some((k) => expected[k] !== undefined && actual[k] !== expected[k]) ||
      Math.abs(actual.startSec - expected.startSec) > toleranceSec ||
      Math.abs(actual.durationSec - expected.durationSec) > toleranceSec
    )
      throw new Error('Codec, alignment or timestamp mismatch');
    await run(
      'ffmpeg',
      [
        '-nostdin',
        '-v',
        'error',
        '-xerror',
        '-protocol_whitelist',
        'file',
        '-i',
        resolve(file),
        '-f',
        'null',
        '-',
      ],
      limits,
    );
    const checksumSha256 = await hashFile(file);
    if (expected.sha256 && expected.sha256 !== checksumSha256)
      throw new Error('Media checksum mismatch');
    return { verified: true, reason: 'Streams, duration and decoding verified', checksumSha256 };
  } catch (error) {
    return { verified: false, reason: String(error), checksumSha256: '' };
  }
}

export async function executeMediaPartition(
  spec: LogicalWorkloadInput,
  partition: PlannedPartitionSpec,
  workspaceDir: string,
  inputDir = workspaceDir,
): Promise<MediaPartial> {
  const { start, end } = partition;
  const input = parse(spec);
  const commands = buildFfmpegSegmentCommands(spec, workspaceDir, start, inputDir);
  if (commands.length !== end - start) throw new Error('Missing media segments');
  const segments: MediaPartial['segments'] = [];
  for (const [i, args] of commands.entries()) {
    const source = input.segments[i];
    if (source.sha256 && (await hashFile(resolve(inputDir, source.path))) !== source.sha256)
      throw new Error('Media input checksum mismatch');
    await run('ffmpeg', args, limits);
    const file = args[args.length - 1];
    const info = await probeMediaCompatibilityWithFfprobe(file);
    if (!info.keyframeAligned || Math.abs(info.durationSec - source.durationSec) > 0.05)
      throw new Error('Segment verification failed');
    segments.push({
      ...info,
      startSec: source.startSec,
      path: basename(file),
      bytes: (await stat(file)).size,
      sha256: await hashFile(file),
    });
  }
  return { start, end, segments };
}

async function hashFile(file: string) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

export class MediaProcessingAdapter extends ApplicationAdapter<
  MediaInput,
  MediaPartial,
  MediaOutput
> {
  readonly adapterId = 'media_processing';
  readonly supportedCategories = ['media_processing', 'video_encoding'];
  readonly supportedOperations = ['transcode_segments', 'audio_extract_segments', 'concat_verify'];
  protected readonly defaultItemMs = 1000;
  parseInput = parse;
  protected domain(input: MediaInput) {
    return { strategy: 'item' as const, total: input.segments.length };
  }
  protected select(input: MediaInput, p: PlannedPartitionSpec) {
    const segments = input.segments.slice(p.start, p.end);
    if (!input.reencodeToUniform) return { ...input, segments };
    let cursor = input.segments.slice(0, p.start).reduce((end, s) => end + s.durationSec, 0);
    const normalized = segments.map((s) => {
      const startSec = cursor;
      cursor += s.durationSec;
      return { ...s, startSec };
    });
    return { ...input, uniformTarget: metadata.parse(input.segments[0]), segments: normalized };
  }
  override async prepareExecution(p: PlannedPartitionSpec, ctx: { workspaceDir?: string }) {
    const task = await super.prepareExecution(p, ctx);
    for (let index = p.start; index < p.end; index++) {
      task.outputDeclarations.push({
        relativePath: 'segment-' + index + '.mkv',
        format: 'file',
        maxBytes: 10 * 1024 ** 3,
      });
    }
    return task;
  }
  override async collectPartialResults(
    partitionId: string,
    attemptId: string,
    raw: PartialArtifactInput[],
  ) {
    const result = await super.collectPartialResults(partitionId, attemptId, raw.slice(0, 1));
    const segments = result.data.segments;
    if (raw.length !== segments.length + 1) throw new Error('Missing segment artifacts');
    for (const [i, segment] of segments.entries()) {
      const file = raw[i + 1];
      if (
        segment.bytes !== file.bytes.length ||
        segment.sha256 !== file.sha256 ||
        sha256(file.bytes) !== segment.sha256
      )
        throw new Error('Segment checksum mismatch');
    }
    return result;
  }
  protected parsePartial(value: unknown) {
    const result = partial.parse(value);
    if (result.end - result.start !== result.segments.length)
      throw new Error('Incomplete segment manifest');
    return result;
  }
  protected merge(_spec: LogicalWorkloadInput, parts: MediaPartial[]): MediaOutput {
    const segments = parts.flatMap((p) => p.segments);
    checkSequence(segments);
    return { segments, durationSec: segments.reduce((sum, s) => sum + s.durationSec, 0) };
  }
  protected checkOutput(spec: LogicalWorkloadInput, out: MediaOutput) {
    const input = parse(spec);
    const segments = z.array(produced).min(1).parse(out.segments);
    checkSequence(segments);
    return (
      input.segments.length === segments.length &&
      segments.every((s, i) => Math.abs(s.durationSec - input.segments[i].durationSec) < 0.05) &&
      Math.abs(out.durationSec - segments.reduce((sum, s) => sum + s.durationSec, 0)) < 1e-6
    );
  }
}
