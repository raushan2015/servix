// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';
import type { LogicalWorkloadInput, PlannedPartitionSpec } from './adapter.types.js';
import { ApplicationAdapter } from './application-adapter.js';

const field = z.string().min(1);
const value = z.union([z.string(), z.number(), z.boolean()]);
const row = z.record(field, value);
type Row = z.infer<typeof row>;
const index = z.int().nonnegative();
const column = z.object({ name: field, type: z.enum(['string', 'number', 'boolean']) });
const schema = z.object({
  format: z.enum(['ndjson', 'csv']),
  schema: z.union([
    z.array(column),
    z.object({ fields: z.array(column) }).transform((s) => s.fields),
    z.object({ columns: z.array(column) }).transform((s) => s.columns),
  ]),
  data: z.string().optional(),
  recordCount: z.int().positive().optional(),
  recordRanges: z
    .array(z.object({ start: index, end: index }))
    .min(1)
    .optional(),
  byteRanges: z
    .array(z.object({ offsetStart: index, offsetEnd: index }))
    .min(1)
    .optional(),
  files: z
    .array(
      z.object({
        id: field,
        uri: field.optional(),
        data: z.string().optional(),
        bytes: index.optional(),
        sha256: z.hash('sha256').optional(),
      }),
    )
    .min(1)
    .optional(),
  field: field.optional(),
  sortBy: field.optional(),
  partitionSafe: z.boolean().optional(),
  filter: z.object({ field, op: z.enum(['eq', 'ne', 'gt', 'gte', 'lt', 'lte']), value }).optional(),
  map: z.object({ field, multiply: z.number().default(1), add: z.number().default(0) }).optional(),
});
type Dataset = z.infer<typeof schema>;
const partial = z.object({
  start: index,
  end: index,
  count: index,
  sum: z.number(),
  sumUnits: z
    .string()
    .max(660)
    .regex(/^-?\d+$/)
    .optional(),
  min: z.number().nullable(),
  max: z.number().nullable(),
  records: z.array(row).optional(),
});
type PartialData = z.infer<typeof partial>;
type Output = { count: number; value: number | null; records?: Row[] };
const numeric = ['sum', 'avg', 'min', 'max'];
function parse(spec: LogicalWorkloadInput) {
  const input = schema.parse(spec.input);
  const { schema: columns, files, recordRanges, byteRanges, recordCount, data } = input;
  const types = new Map(columns.map((c) => [c.name, c.type]));
  if (!types.size || types.size !== columns.length)
    throw new Error('Missing or duplicate schema columns');
  if (!recordCount && !files && !recordRanges && !byteRanges)
    throw new Error('Explicit partition bounds required');
  if ([files, recordRanges, byteRanges].filter(Boolean).length > 1)
    throw new Error('Ambiguous ranges');
  if (files && new Set(files.map((f) => f.id)).size !== files.length)
    throw new Error('Duplicate file');
  let cursor = 0;
  for (const r of recordRanges ?? []) {
    if (r.start !== cursor || r.end <= r.start) throw new Error('Record gap or overlap');
    cursor = r.end;
  }
  if (recordRanges && recordCount && cursor !== recordCount)
    throw new Error('Record coverage mismatch');
  for (const b of byteRanges ?? []) {
    if (b.offsetStart !== cursor || b.offsetEnd <= cursor) throw new Error('Byte gap or overlap');
    cursor = b.offsetEnd;
  }
  if (byteRanges && data !== undefined && cursor !== Buffer.byteLength(data))
    throw new Error('Byte coverage mismatch');
  if (numeric.includes(spec.operation ?? '') && types.get(input.field ?? '') !== 'number')
    throw new Error('Numeric schema field required');
  if ((spec.operation === 'filter' && !input.filter) || (spec.operation === 'map' && !input.map))
    throw new Error('Missing transformation');
  if (
    (input.filter && types.get(input.filter.field) !== typeof input.filter.value) ||
    (input.map && types.get(input.map.field) !== 'number') ||
    (input.sortBy && !types.has(input.sortBy))
  )
    throw new Error('Transformation violates schema');
  if (spec.operation === 'stateful_cursor' && !input.partitionSafe)
    throw new Error('Cursor is not partition safe');
  return input;
}
function domain(input: Dataset) {
  if (input.files)
    return {
      strategy: 'file' as const,
      files: input.files.map((f) => f.id),
      total: input.files.length,
    };
  // Explicit ranges are atomic units. Never split a CSV row at an arbitrary offset.
  if (input.byteRanges || input.recordRanges)
    return {
      strategy: 'application_defined' as const,
      total: (input.byteRanges ?? input.recordRanges!).length,
    };
  return { strategy: 'range' as const, total: input.recordCount! };
}

function csvRows(data: string) {
  const rows: string[][] = [];
  let cells: string[] = [],
    cell = '',
    quoted = false,
    closed = false;
  for (let i = 0; i < data.length; i++) {
    const ch = data[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (data[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (ch === ',' || ch === '\n' || ch === '\r') {
      cells.push(cell);
      closed = false;
      cell = '';
      if (ch !== ',') {
        rows.push(cells);
        cells = [];
        if (ch === '\r' && data[i + 1] === '\n') i++;
      }
    } else if (closed || (ch === '"' && cell)) throw new Error('Invalid CSV quoting');
    else if (ch === '"') quoted = true;
    else cell += ch;
  }
  if (quoted) throw new Error('Unterminated CSV');
  if (cell || closed || cells.length) rows.push([...cells, cell]);
  return rows;
}
function checkRow(input: Dataset, raw: unknown): Row {
  const parsed = row.parse(raw);
  if (
    Object.keys(parsed).length !== input.schema.length ||
    input.schema.some((c) => typeof parsed[c.name] !== c.type)
  )
    throw new Error('Record schema mismatch');
  return parsed;
}
function read(input: Dataset, data?: string, header = true) {
  if (data === undefined) throw new Error('Materialized dataset required');
  if (input.format === 'ndjson')
    return data
      .split(/\r?\n/)
      .filter((s) => s.trim())
      .map((s) => checkRow(input, JSON.parse(s)));
  const rows = csvRows(data);
  if (header) {
    const labels = rows.shift();
    if (labels?.length !== input.schema.length || input.schema.some((c, i) => labels[i] !== c.name))
      throw new Error('CSV header schema mismatch');
  }
  return rows.map((cells) => {
    if (cells.length !== input.schema.length) throw new Error('CSV row schema mismatch');
    return checkRow(
      input,
      Object.fromEntries(
        input.schema.map(({ name, type }, i) => {
          const s = cells[i];
          if (
            (type === 'number' && !s.trim()) ||
            (type === 'boolean' && !['true', 'false'].includes(s))
          )
            throw new Error('CSV type mismatch');
          return [name, type === 'number' ? Number(s) : type === 'boolean' ? s === 'true' : s];
        }),
      ),
    );
  });
}
function readPartition(input: Dataset, start: number, end: number) {
  if (input.files) return input.files.slice(start, end).flatMap((f) => read(input, f.data));
  if (input.byteRanges) {
    const data = Buffer.from(input.data ?? '');
    return input.byteRanges.slice(start, end).flatMap(({ offsetStart: a, offsetEnd: b }) => {
      if ((a && data[a - 1] !== 10) || (b !== data.length && data[b - 1] !== 10) || b > data.length)
        throw new Error('Range must be aligned to records');
      return read(input, data.toString('utf8', a, b), a === 0);
    });
  }
  const all = read(input, input.data);
  const ranges = input.recordRanges;
  if (all.length !== (ranges ? ranges[ranges.length - 1].end : input.recordCount))
    throw new Error('Record count mismatch');
  return all.slice(ranges ? ranges[start].start : start, ranges ? ranges[end - 1].end : end);
}
function matches(r: Row, f: NonNullable<Dataset['filter']>) {
  const a = r[f.field],
    b = f.value;
  switch (f.op) {
    case 'eq':
      return a === b;
    case 'ne':
      return a !== b;
    case 'gt':
      return a > b;
    case 'gte':
      return a >= b;
    case 'lt':
      return a < b;
    case 'lte':
      return a <= b;
  }
}
function ordered(records: Row[], key?: string) {
  return key ? records.sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0)) : records;
}

// Every finite JS number has a decimal representation with exponent >= -324.
// Keep an integer accumulator at that scale until the final reduction. This
// avoids partition-dependent rounding, including across cancellation.
function decimalUnits(value: number) {
  if (!Number.isFinite(value)) throw new Error('Non-finite dataset value');
  const [mantissa, exp] = value.toExponential().split('e');
  const decimals = mantissa.includes('.') ? mantissa.length - mantissa.indexOf('.') - 1 : 0;
  return BigInt(mantissa.replace('.', '')) * 10n ** BigInt(324 + Number(exp) - decimals);
}
function rounded(units: bigint) {
  return Number(units.toString() + 'e-324');
}

export function executeDatasetPartitionReference(
  spec: LogicalWorkloadInput,
  partition?: PlannedPartitionSpec,
): PartialData {
  const input = parse(spec);
  if (!operations.includes(spec.operation ?? ''))
    throw new Error('Unsupported non-partitionable operation');
  const start = partition?.start ?? 0,
    end = partition?.end ?? domain(input).total;
  const { map, filter } = input;
  let units = 0n;
  const result: PartialData = { start, end, count: 0, sum: 0, min: null, max: null };
  if (!numeric.includes(spec.operation!) && spec.operation !== 'count') result.records = [];
  for (const r of readPartition(input, start, end)) {
    if (filter && !matches(r, filter)) continue;
    if (map) r[map.field] = Number(r[map.field]) * map.multiply + map.add;
    result.count++;
    if (numeric.includes(spec.operation!)) {
      const n = Number(r[input.field!]);
      if (spec.operation === 'sum' || spec.operation === 'avg') units += decimalUnits(n);
      result.min = Math.min(result.min ?? n, n);
      result.max = Math.max(result.max ?? n, n);
    }
    result.records?.push(r);
  }
  if (spec.operation === 'sum' || spec.operation === 'avg') {
    result.sumUnits = units.toString();
    result.sum = rounded(units);
  }
  if (result.records) ordered(result.records, input.sortBy);
  return partial.parse(result);
}
const operations = ['filter', 'map', 'sum', 'count', 'min', 'max', 'avg', 'stateful_cursor'];
export class DatasetProcessingAdapter extends ApplicationAdapter<Dataset, PartialData, Output> {
  readonly adapterId = 'dataset_processing';
  readonly supportedCategories = ['dataset_processing', 'data_processing'];
  readonly supportedOperations = operations;
  protected readonly defaultItemMs = 0.1;
  parseInput = parse;
  protected domain = domain;
  protected select(input: Dataset, p: PlannedPartitionSpec) {
    const { data, files, byteRanges, recordRanges, ...config } = input;
    const { start, end } = p;
    if (files) return { ...config, files: files.slice(start, end) };
    if (data !== undefined) {
      const records = readPartition(input, start, end);
      return {
        ...config,
        format: 'ndjson',
        recordCount: records.length,
        data: records.map((r) => JSON.stringify(r)).join('\n'),
      };
    }
    if (byteRanges) return { ...config, byteRanges: byteRanges.slice(start, end) };
    return { ...config, recordRanges: recordRanges?.slice(start, end) ?? [{ start, end }] };
  }
  protected parsePartial(value: unknown) {
    return partial.parse(value);
  }
  protected merge(spec: LogicalWorkloadInput, parts: PartialData[]): Output {
    const input = parse(spec);
    let count = 0,
      units = 0n,
      min: number | null = null,
      max: number | null = null;
    for (const p of parts) {
      count += p.count;
      const amount = p.sumUnits === undefined ? decimalUnits(p.sum) : BigInt(p.sumUnits);
      if (rounded(amount) !== p.sum) throw new Error('Inconsistent sum accumulator');
      units += amount;
      if (p.min !== null) min = Math.min(min ?? p.min, p.min);
      if (p.max !== null) max = Math.max(max ?? p.max, p.max);
      if (
        p.count &&
        numeric.includes(spec.operation!) &&
        (p.min === null || p.max === null || p.min > p.max)
      )
        throw new Error('Invalid numeric accumulator');
      if (p.records && p.records.length !== p.count) throw new Error('Invalid record count');
    }
    const sum = rounded(units);
    switch (spec.operation) {
      case 'sum':
        return { count, value: sum };
      case 'count':
        return { count, value: count };
      case 'min':
        return { count, value: min };
      case 'max':
        return { count, value: max };
      case 'avg':
        return { count, value: count ? sum / count : null };
      default:
        return {
          count,
          value: null,
          records: ordered(
            parts.flatMap((p) => p.records ?? []),
            input.sortBy,
          ),
        };
    }
  }
  protected checkOutput(spec: LogicalWorkloadInput, out: Output) {
    const input = parse(spec);
    if (!Number.isSafeInteger(out.count) || out.count < 0) return false;
    if (
      input.recordCount &&
      (input.filter ? out.count > input.recordCount : out.count !== input.recordCount)
    )
      return false;
    if (numeric.includes(spec.operation!) || spec.operation === 'count')
      return Number.isFinite(out.value) || (!out.count && out.value === null);
    return out.records?.length === out.count && out.records.every((r) => checkRow(input, r));
  }
}
