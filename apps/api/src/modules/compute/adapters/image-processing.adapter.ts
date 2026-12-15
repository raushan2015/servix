// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';
import { ApplicationAdapter } from './application-adapter.js';
import type { LogicalWorkloadInput, PlannedPartitionSpec } from './adapter.types.js';
import { decodePixels, encodePixels, grid, resize, type Pixels } from './pixels.js';
import { sha256 } from './integrity.js';

const dimension = z.int().positive();
const format = z.enum(['ppm', 'pgm', 'raw', 'bmp']);
const imageSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        uri: z.string().optional(),
        sha256: z.hash('sha256'),
        bytes: dimension,
        width: dimension.optional(),
        height: dimension.optional(),
        format: z.string().min(1),
        dataBase64: z.string().optional(),
      }),
    )
    .min(1),
  width: dimension.optional(),
  height: dimension.optional(),
  outputFormat: format.optional(),
  tileSafe: z.boolean().optional(),
  tileGrid: z.object({ rows: dimension, columns: dimension }).optional(),
  filter: z.enum(['invert', 'grayscale']).default('invert'),
});
type ImageInput = z.infer<typeof imageSchema>;
const entry = z.object({
  id: z.string(),
  width: dimension,
  height: dimension,
  bytes: dimension,
  format,
  sha256: z.hash('sha256'),
  dataBase64: z.string(),
});
type Entry = z.infer<typeof entry>;
const partial = z.object({
  start: z.int().nonnegative(),
  end: dimension,
  manifest: z.array(entry),
});
type ImagePartial = z.infer<typeof partial>;

function parse(spec: LogicalWorkloadInput) {
  const input = imageSchema.parse(spec.input);
  if (new Set(input.items.map((i) => i.id)).size !== input.items.length)
    throw new Error('Duplicate image ID');
  if (['resize', 'thumbnail'].includes(spec.operation ?? '') && (!input.width || !input.height))
    throw new Error('Missing target dimensions');
  if (spec.operation === 'convert_format' && !input.outputFormat)
    throw new Error('Missing target format');
  if (input.tileGrid || spec.operation === 'tiled_filter') {
    if (
      spec.operation !== 'tiled_filter' ||
      !input.tileSafe ||
      !input.tileGrid ||
      input.items.length !== 1
    )
      throw new Error('A tile-safe filter, single image and explicit tile grid are required');
    const { rows, columns } = input.tileGrid;
    if (
      !Number.isSafeInteger(rows * columns) ||
      rows > (input.items[0].height ?? Infinity) ||
      columns > (input.items[0].width ?? Infinity)
    )
      throw new Error('Invalid tile dimensions');
  }
  return input;
}
function area(input: ImageInput) {
  return input.tileGrid
    ? {
        strategy: 'application_defined' as const,
        total: input.tileGrid.rows * input.tileGrid.columns,
      }
    : { strategy: 'item' as const, total: input.items.length };
}
function decode(item: ImageInput['items'][number]) {
  if (!item.dataBase64) throw new Error('Reference execution needs materialized pixels');
  const bytes = Buffer.from(item.dataBase64, 'base64');
  if (bytes.length !== item.bytes || sha256(bytes) !== item.sha256)
    throw new Error('Image checksum mismatch');
  const source = decodePixels(bytes, item.format, item.width, item.height);
  if ((item.width && item.width !== source.width) || (item.height && item.height !== source.height))
    throw new Error('Image dimensions mismatch');
  return source;
}
function encode(id: string, image: Pixels, format: Entry['format']): Entry {
  const bytes = encodePixels(image, format);
  return {
    id,
    width: image.width,
    height: image.height,
    format,
    sha256: sha256(bytes),
    bytes: bytes.length,
    dataBase64: bytes.toString('base64'),
  };
}
function tileBounds(
  source: { width: number; height: number },
  layout: NonNullable<ImageInput['tileGrid']>,
  index: number,
) {
  const x = index % layout.columns,
    y = Math.floor(index / layout.columns);
  const left = Math.floor((source.width * x) / layout.columns),
    top = Math.floor((source.height * y) / layout.rows);
  return {
    left,
    top,
    width: Math.floor((source.width * (x + 1)) / layout.columns) - left,
    height: Math.floor((source.height * (y + 1)) / layout.rows) - top,
  };
}
function stitch(input: ImageInput, tiles: Entry[]) {
  const item = input.items[0];
  const source =
    item.width && item.height ? { width: item.width, height: item.height } : decode(item);
  const out = grid(source.width, source.height);
  tiles.forEach((tile, i) => {
    const { left, top, width, height } = tileBounds(out, input.tileGrid!, i);
    if (tile.id !== item.id + '#' + i || width !== tile.width || height !== tile.height)
      throw new Error('Mismatched tile');
    const { rgb } = decode(tile);
    for (let y = 0; y < height; y++)
      rgb.copy(out.rgb, ((top + y) * out.width + left) * 3, y * width * 3, (y + 1) * width * 3);
  });
  return encode(item.id, out, input.outputFormat ?? 'ppm');
}

export async function executeImageTransformReference(
  spec: LogicalWorkloadInput,
  partition?: PlannedPartitionSpec,
): Promise<ImagePartial> {
  const input = parse(spec);
  const start = partition?.start ?? 0,
    end = partition?.end ?? area(input).total;
  const manifest: Entry[] = [];
  const target = input.outputFormat ?? 'ppm';
  if (input.tileGrid) {
    const item = input.items[0],
      source = decode(item);
    for (let i = start; i < end; i++) {
      const { left, top, width, height } = tileBounds(source, input.tileGrid, i);
      const tile = grid(width, height);
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const src = ((top + y) * source.width + left + x) * 3;
          const dst = (y * width + x) * 3;
          const gray = Math.round(
            (source.rgb[src] + source.rgb[src + 1] + source.rgb[src + 2]) / 3,
          );
          for (let c = 0; c < 3; c++)
            tile.rgb[dst + c] = input.filter === 'invert' ? 255 - source.rgb[src + c] : gray;
        }
      manifest.push(encode(item.id + '#' + i, tile, 'raw'));
    }
    if (!partition) return { start, end, manifest: [stitch(input, manifest)] };
  } else {
    // Handle both whole-input (slice [start, end)) and pre-sliced partition input (length === end - start).
    const selectedItems =
      partition && input.items.length === end - start && start > 0
        ? input.items
        : input.items.slice(start, end);
    for (const item of selectedItems) {
      const source = decode(item);
      let out = source;
      if (spec.operation === 'resize') out = resize(source, input.width!, input.height!);
      else if (spec.operation === 'thumbnail') {
        const scale = Math.min(1, input.width! / source.width, input.height! / source.height);
        out = resize(
          source,
          Math.max(1, Math.round(source.width * scale)),
          Math.max(1, Math.round(source.height * scale)),
        );
      } else if (spec.operation !== 'convert_format')
        throw new Error('Unsupported image operation');
      manifest.push(encode(item.id, out, target));
    }
  }
  return { start, end, manifest };
}

export class ImageProcessingAdapter extends ApplicationAdapter<
  ImageInput,
  ImagePartial,
  { manifest: Entry[] }
> {
  readonly adapterId: string = 'image_processing';
  readonly supportedCategories = ['image_processing'];
  readonly supportedOperations = ['resize', 'convert_format', 'thumbnail', 'tiled_filter'];
  protected readonly defaultItemMs = 50;
  parseInput = parse;
  protected domain = area;
  protected select(input: ImageInput, p: PlannedPartitionSpec) {
    return input.tileGrid ? input : { ...input, items: input.items.slice(p.start, p.end) };
  }
  protected parsePartial(value: unknown) {
    const result = partial.parse(value);
    if (result.manifest.length !== result.end - result.start)
      throw new Error('Incomplete image manifest');
    return result;
  }
  protected merge(spec: LogicalWorkloadInput, parts: ImagePartial[]) {
    const input = parse(spec),
      manifest = parts.flatMap((p) => p.manifest);
    return { manifest: input.tileGrid ? [stitch(input, manifest)] : manifest };
  }
  protected checkOutput(spec: LogicalWorkloadInput, output: { manifest: Entry[] }) {
    const input = parse(spec);
    return (
      output.manifest.length === input.items.length &&
      output.manifest.every((item, i) => {
        decode(item);
        return (
          item.id === input.items[i].id &&
          item.format === (input.outputFormat ?? 'ppm') &&
          (spec.operation !== 'resize' ||
            (item.width === input.width && item.height === input.height))
        );
      })
    );
  }
}
