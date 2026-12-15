// Author: RAUSHAN KUMAR CHAUDHARY
import { STATUS_CODES } from 'node:http';
import { Catch, HttpException, Logger, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import { Prisma } from '@servix/database';
import type { Response } from 'express';
import { RequestContextStore } from '../context/request-context.js';

const DEFAULT_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  429: 'RATE_LIMITED',
};

/** Every error leaves the API as RFC 9457 application/problem+json. */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    let status = 500;
    let code = 'INTERNAL';
    let detail = 'Something went wrong. Try again later.';
    let errors: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      code = DEFAULT_CODES[status] ?? `HTTP_${status}`;
      if (typeof body === 'string') detail = body;
      else if (body && typeof body === 'object') {
        const b = body as { code?: string; message?: string | string[]; errors?: unknown };
        code = b.code ?? code;
        detail = Array.isArray(b.message) ? b.message.join('; ') : (b.message ?? exception.message);
        errors = b.errors;
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2025') [status, code, detail] = [404, 'NOT_FOUND', 'Resource not found'];
      else if (exception.code === 'P2002') [status, code, detail] = [409, 'ALREADY_EXISTS', 'A record with these values already exists'];
      else if (exception.code === 'P2003') [status, code, detail] = [409, 'REFERENCE_INVALID', 'A referenced record does not exist'];
    }

    if (status >= 500) this.logger.error(exception instanceof Error ? exception.stack : String(exception));

    res
      .status(status)
      .type('application/problem+json')
      .json({
        type: `https://techshan.ai/problems/${code.toLowerCase().replace(/_/g, '-')}`,
        title: STATUS_CODES[status] ?? 'Error',
        status,
        detail,
        code,
        ...(errors !== undefined && { errors }),
        requestId: RequestContextStore.get()?.requestId,
      });
  }
}
