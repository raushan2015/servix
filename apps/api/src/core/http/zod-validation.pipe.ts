// Author: RAUSHAN KUMAR CHAUDHARY
import type { ParameterDecoratorOptions, PipeTransform } from '@nestjs/common';
import { z, type ZodType } from 'zod';
import { badRequest } from '../errors/problem.js';

/** Validates a body/query against a shared Zod contract from @servix/validation. */
export class ZodValidationPipe<T extends ZodType> implements PipeTransform {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw badRequest('VALIDATION_FAILED', result.error.issues[0]?.message ?? 'Validation failed', z.flattenError(result.error));
    }
    return result.data;
  }
}

/**
 * Shorthand: `@Body(zod(createTaskSchema)) body: CreateTaskInput`.
 * The schema is also handed to Nest, so the OpenAPI document (`/api/docs`) describes
 * each route from the same schema that validates it.
 */
export const zod = <T extends ZodType>(schema: T): ParameterDecoratorOptions => ({ schema, pipes: [new ZodValidationPipe(schema)] });
