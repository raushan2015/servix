// Author: RAUSHAN KUMAR CHAUDHARY
import { HttpException, HttpStatus } from '@nestjs/common';

export interface ProblemBody {
  code: string;
  message: string;
  errors?: unknown;
}

/**
 * Throw a problem with a stable machine-readable code, rendered as RFC 9457
 * problem+json by ProblemDetailsFilter.
 */
export function problem(status: HttpStatus, code: string, message: string, errors?: unknown): HttpException {
  return new HttpException({ code, message, errors } satisfies ProblemBody, status);
}

export const notFound = (what = 'Resource') => problem(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${what} not found`);
export const conflict = (code: string, message: string) => problem(HttpStatus.CONFLICT, code, message);
export const badRequest = (code: string, message: string, errors?: unknown) =>
  problem(HttpStatus.BAD_REQUEST, code, message, errors);
