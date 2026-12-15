// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';
import type { LogicalWorkloadInput, PlannedPartitionSpec } from './adapter.types.js';
import { ApplicationAdapter } from './application-adapter.js';

const positiveInt = z.int().positive();
const schema = z.object({
  unitCount: positiveInt.max(100_000),
  iterationsPerUnit: positiveInt.max(5_000_000).default(10_000),
  seed: z.int().nonnegative().default(42),
  lowerBound: z.number().finite().default(0),
  upperBound: z.number().finite().default(1),
  rangeStart: z.int().nonnegative().default(2),
  vectorA: z.array(z.number().finite()).optional(),
  vectorB: z.array(z.number().finite()).optional(),
});
type ScientificInput = z.infer<typeof schema>;

const partialSchema = z.object({
  start: z.int().nonnegative(),
  end: positiveInt,
  unitsProcessed: positiveInt,
  iterationsProcessed: z.int().nonnegative(),
  accumulator: z.number().finite(),
  secondaryAccumulator: z.number().finite().default(0),
});
type ScientificPartial = z.infer<typeof partialSchema>;

type ScientificOutput = {
  operation: string;
  unitsProcessed: number;
  iterationsProcessed: number;
  result: number;
};

function parse(spec: LogicalWorkloadInput): ScientificInput {
  const input = schema.parse(spec.input);
  if (spec.operation === 'numerical_integration' && input.upperBound <= input.lowerBound) {
    throw new Error('upperBound must exceed lowerBound');
  }
  if (spec.operation === 'vector_dot_sum') {
    if (!input.vectorA || !input.vectorB || input.vectorA.length !== input.vectorB.length || input.vectorA.length === 0) {
      throw new Error('vectorA and vectorB of matching non-empty lengths are required');
    }
  }
  return input;
}

/** Deterministic splitmix32 PRNG per unit index + seed for partition-invariant Monte Carlo. */
function deterministicUnitSample(seed: number, step: number): number {
  let x = (seed ^ Math.imul(step + 1, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function isPrime(n: number): boolean {
  if (n < 2) return false;
  if (n % 2 === 0) return n === 2;
  const limit = Math.floor(Math.sqrt(n));
  for (let d = 3; d <= limit; d += 2) {
    if (n % d === 0) return false;
  }
  return true;
}

export function executeScientificPartitionReference(
  spec: LogicalWorkloadInput,
  partition?: PlannedPartitionSpec,
): ScientificPartial {
  const input = parse(spec);
  const start = partition?.start ?? 0;
  const end = partition?.end ?? input.unitCount;
  if (start >= end || end > input.unitCount) throw new Error('Invalid scientific partition range');

  let acc = 0;
  let sec = 0;
  let iterTotal = 0;

  if (spec.operation === 'monte_carlo_pi') {
    for (let u = start; u < end; u++) {
      let inside = 0;
      const base = u * input.iterationsPerUnit;
      for (let k = 0; k < input.iterationsPerUnit; k++) {
        const x = deterministicUnitSample(input.seed, base + k * 2);
        const y = deterministicUnitSample(input.seed + 1013904223, base + k * 2 + 1);
        if (x * x + y * y <= 1) inside++;
      }
      acc += inside;
      iterTotal += input.iterationsPerUnit;
    }
  } else if (spec.operation === 'numerical_integration') {
    const totalSubSteps = input.unitCount * input.iterationsPerUnit;
    const h = (input.upperBound - input.lowerBound) / totalSubSteps;
    for (let u = start; u < end; u++) {
      const s0 = u * input.iterationsPerUnit;
      const s1 = s0 + input.iterationsPerUnit;
      for (let step = s0; step < s1; step++) {
        const x = input.lowerBound + (step + 0.5) * h;
        // Integrate deterministic smooth bounded integrand: 4 / (1 + x^2) over [0,1] -> pi
        acc += (4 / (1 + x * x)) * h;
      }
      iterTotal += input.iterationsPerUnit;
    }
  } else if (spec.operation === 'vector_dot_sum') {
    const vecA = input.vectorA!;
    const vecB = input.vectorB!;
    const perUnit = Math.ceil(vecA.length / input.unitCount);
    // Support both whole vectors and pre-sliced partition vectors.
    const isPreSliced = start * perUnit >= vecA.length || (partition != null && vecA.length === (end - start) * perUnit && start > 0);
    const sliceStart = isPreSliced ? 0 : start * perUnit;
    const sliceEnd = isPreSliced
      ? vecA.length
      : end === input.unitCount
        ? vecA.length
        : Math.min(vecA.length, end * perUnit);
    for (let u = sliceStart; u < sliceEnd; u++) {
      acc += vecA[u]! * vecB[u]!;
      sec += Math.abs(vecA[u]!);
    }
    iterTotal = Math.max(1, sliceEnd - sliceStart);
  } else if (spec.operation === 'prime_range_count') {
    const stepSize = Math.max(1, input.iterationsPerUnit);
    for (let u = start; u < end; u++) {
      const a = input.rangeStart + u * stepSize;
      const b = a + stepSize;
      for (let n = a; n < b; n++) {
        if (isPrime(n)) {
          acc++;
          sec = Math.max(sec, n);
        }
      }
      iterTotal += stepSize;
    }
  } else {
    throw new Error('Unsupported scientific operation: ' + spec.operation);
  }

  return partialSchema.parse({
    start,
    end,
    unitsProcessed: end - start,
    iterationsProcessed: iterTotal,
    accumulator: acc,
    secondaryAccumulator: sec,
  });
}

export class ScientificProcessingAdapter extends ApplicationAdapter<
  ScientificInput,
  ScientificPartial,
  ScientificOutput
> {
  readonly adapterId = 'scientific_processing';
  readonly supportedCategories = ['scientific', 'general', 'batch'];
  readonly supportedOperations = [
    'monte_carlo_pi',
    'numerical_integration',
    'vector_dot_sum',
    'prime_range_count',
  ];
  protected readonly defaultItemMs = 20;
  parseInput = parse;

  protected domain(input: ScientificInput) {
    return { strategy: 'range' as const, total: input.unitCount };
  }

  protected select(input: ScientificInput, p: PlannedPartitionSpec) {
    // Keep unitCount whole so step indexing remains global/partition-invariant,
    // and only slice large vectors when vector_dot_sum is used.
    if (input.vectorA && input.vectorB) {
      const perUnit = Math.ceil(input.vectorA.length / input.unitCount);
      const s0 = p.start * perUnit;
      const s1 = p.end === input.unitCount ? input.vectorA.length : Math.min(input.vectorA.length, p.end * perUnit);
      return {
        ...input,
        vectorA: input.vectorA.slice(s0, s1),
        vectorB: input.vectorB.slice(s0, s1),
      };
    }
    return input;
  }

  protected parsePartial(value: unknown) {
    return partialSchema.parse(value);
  }

  protected merge(spec: LogicalWorkloadInput, parts: ScientificPartial[]): ScientificOutput {
    let unitsProcessed = 0;
    let iterationsProcessed = 0;
    let totalAcc = 0;
    for (const p of parts) {
      unitsProcessed += p.unitsProcessed;
      iterationsProcessed += p.iterationsProcessed;
      totalAcc += p.accumulator;
    }
    const result =
      spec.operation === 'monte_carlo_pi'
        ? (4 * totalAcc) / Math.max(1, iterationsProcessed)
        : totalAcc;
    return {
      operation: spec.operation ?? 'unknown',
      unitsProcessed,
      iterationsProcessed,
      result,
    };
  }

  protected checkOutput(spec: LogicalWorkloadInput, output: ScientificOutput) {
    const input = parse(spec);
    return (
      output.unitsProcessed === input.unitCount &&
      Number.isFinite(output.result) &&
      output.iterationsProcessed > 0
    );
  }
}
