// Author: RAUSHAN KUMAR CHAUDHARY
import { STATUS_CODES } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import type { Auth } from '@servix/auth';
import type { NextFunction, Request, Response } from 'express';
import { Logger } from 'nestjs-pino';
import { AUTH } from '../auth/auth.constants.js';
import { resolvePrincipal } from '../auth/principal.js';
import { RequestContextStore } from '../context/request-context.js';
import { PrismaService } from '../database/prisma.service.js';
import { buildApiDocument } from './openapi-document.js';

const DOCS_PATH = /^\/api\/docs(?:$|[/-])/;

/**
 * The API's OpenAPI document and Swagger UI at /api/docs (JSON at /api/docs-json), for a signed-in
 * person or an API key. The document itself: ./openapi-document.ts.
 */
export function setupApiDocs(app: NestExpressApplication): void {
  const auth = app.get<Auth>(AUTH);
  const prisma = app.get(PrismaService);

  app.use(async (req: Request, res: Response, next: NextFunction) => {
    if (!DOCS_PATH.test(req.path)) return next();
    let signedIn = false;
    try {
      signedIn = !!(await resolvePrincipal(req, auth, prisma));
    } catch {
      // an invalid or expired API key
    }
    if (signedIn) {
      // Many installs are opened over plain http (a LAN address): there the browser would ask for Swagger UI's
      // scripts over https and the page would stay empty.
      const csp = res.getHeader('Content-Security-Policy');
      if (typeof csp === 'string') res.setHeader('Content-Security-Policy', csp.replace(/;?upgrade-insecure-requests/, ''));
      return next();
    }
    // The page itself, opened in a browser, goes to the sign-in page and comes back.
    if (req.method === 'GET' && (req.path === '/api/docs' || req.path === '/api/docs/') && !req.header('authorization')) {
      return res.redirect(302, `/login?next=${encodeURIComponent('/api/docs')}`);
    }
    res
      .status(401)
      .type('application/problem+json')
      .json({
        type: 'https://techshan.ai/problems/unauthenticated',
        title: STATUS_CODES[401],
        status: 401,
        detail: 'Sign in or send an API key to read the API docs',
        code: 'UNAUTHENTICATED',
        requestId: RequestContextStore.get()?.requestId,
      });
  });

  try {
    // Sections start closed (a table of contents of ~40), and the filter box finds one by name.
    SwaggerModule.setup('api/docs', app, () => buildApiDocument(app), { customSiteTitle: 'Servix API', swaggerOptions: { docExpansion: 'none', filter: true } });
  } catch (err) {
    // A schema the converter cannot handle must not keep the API from starting.
    app.get(Logger).warn(`API docs not built: ${err instanceof Error ? err.message : String(err)}`);
  }
}
