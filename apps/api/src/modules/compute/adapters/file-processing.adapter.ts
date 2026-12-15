// Author: RAUSHAN KUMAR CHAUDHARY
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { z } from 'zod';
import type { LogicalWorkloadInput, PlannedPartitionSpec } from './adapter.types.js';
import { ApplicationAdapter } from './application-adapter.js';
import { sha256 } from './integrity.js';

const fileEntry = z.object({
  id: z.string().min(1).max(160),
  relativePath: z.string().min(1).max(256).optional(),
  sha256: z.hash('sha256'),
  bytes: z.int().nonnegative(),
  dataBase64: z.string().optional(),
});
const inputSchema = z.object({
  files: z.array(fileEntry).min(1).max(2048),
  compressionLevel: z.int().min(1).max(9).default(6),
});
type FileInput = z.infer<typeof inputSchema>;

const processedEntry = z.object({
  id: z.string(),
  inputSha256: z.hash('sha256'),
  inputBytes: z.int().nonnegative(),
  outputSha256: z.hash('sha256'),
  outputBytes: z.int().nonnegative(),
  verified: z.boolean(),
  dataBase64: z.string().optional(),
});
type ProcessedEntry = z.infer<typeof processedEntry>;

const partialSchema = z.object({
  start: z.int().nonnegative(),
  end: z.int().positive(),
  files: z.array(processedEntry),
});
type FilePartial = z.infer<typeof partialSchema>;
type FileOutput = {
  totalFiles: number;
  totalInputBytes: number;
  totalOutputBytes: number;
  files: ProcessedEntry[];
};

function parse(spec: LogicalWorkloadInput): FileInput {
  const input = inputSchema.parse(spec.input);
  if (new Set(input.files.map((f) => f.id)).size !== input.files.length) {
    throw new Error('Duplicate file ID in file_processing input');
  }
  return input;
}

export async function executeFilePartition(
  spec: LogicalWorkloadInput,
  partition?: PlannedPartitionSpec,
  inputDir?: string,
): Promise<FilePartial> {
  const input = parse(spec);
  const start = partition?.start ?? 0;
  const end = partition?.end ?? input.files.length;
  const slice = partition && input.files.length > end - start ? input.files.slice(start, end) : input.files;
  const processed: ProcessedEntry[] = [];

  for (const item of slice) {
    let buf: Buffer;
    if (item.dataBase64 !== undefined) {
      buf = Buffer.from(item.dataBase64, 'base64');
    } else if (inputDir && item.relativePath) {
      buf = await readFile(resolve(inputDir, item.relativePath));
    } else {
      throw new Error(`Missing materialized payload for file ${item.id}`);
    }

    const actualSha = sha256(buf);
    if (actualSha !== item.sha256 || buf.length !== item.bytes) {
      throw new Error(`File checksum or size mismatch for ${item.id}`);
    }

    if (spec.operation === 'compress_gzip') {
      const gz = gzipSync(buf, { level: input.compressionLevel });
      // Verify lossless round-trip on small/medium payloads so decompression correctness is proved.
      const rt = gunzipSync(gz);
      if (sha256(rt) !== actualSha) throw new Error(`Lossless gzip roundtrip failed for ${item.id}`);
      processed.push({
        id: item.id,
        inputSha256: actualSha,
        inputBytes: buf.length,
        outputSha256: sha256(gz),
        outputBytes: gz.length,
        verified: true,
        dataBase64: gz.toString('base64'),
      });
    } else if (spec.operation === 'hash_manifest' || spec.operation === 'checksum_verify') {
      processed.push({
        id: item.id,
        inputSha256: actualSha,
        inputBytes: buf.length,
        outputSha256: actualSha,
        outputBytes: buf.length,
        verified: true,
      });
    } else {
      throw new Error('Unsupported file operation: ' + spec.operation);
    }
  }

  return partialSchema.parse({ start, end, files: processed });
}

export class FileProcessingAdapter extends ApplicationAdapter<FileInput, FilePartial, FileOutput> {
  readonly adapterId = 'file_processing';
  readonly supportedCategories = ['general', 'batch', 'data_processing'];
  readonly supportedOperations = ['compress_gzip', 'hash_manifest', 'checksum_verify'];
  protected readonly defaultItemMs = 15;
  parseInput = parse;

  protected domain(input: FileInput) {
    return { strategy: 'file' as const, files: input.files.map((f) => f.id), total: input.files.length };
  }

  protected select(input: FileInput, p: PlannedPartitionSpec) {
    return { ...input, files: input.files.slice(p.start, p.end) };
  }

  protected parsePartial(value: unknown) {
    const parsed = partialSchema.parse(value);
    if (parsed.files.length !== parsed.end - parsed.start) {
      throw new Error('Incomplete file partition output');
    }
    return parsed;
  }

  protected merge(_spec: LogicalWorkloadInput, parts: FilePartial[]): FileOutput {
    const files = parts.flatMap((p) => p.files);
    return {
      totalFiles: files.length,
      totalInputBytes: files.reduce((s, f) => s + f.inputBytes, 0),
      totalOutputBytes: files.reduce((s, f) => s + f.outputBytes, 0),
      files,
    };
  }

  protected checkOutput(spec: LogicalWorkloadInput, out: FileOutput) {
    const input = parse(spec);
    return (
      out.totalFiles === input.files.length &&
      out.files.every((f, i) => f.id === input.files[i]?.id && f.inputSha256 === input.files[i]?.sha256 && f.verified)
    );
  }
}
