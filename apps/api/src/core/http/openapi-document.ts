// Author: RAUSHAN KUMAR CHAUDHARY
import { readFileSync } from 'node:fs';
import { STATUS_CODES } from 'node:http';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ModulesContainer, Reflector } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { APP_VERSION } from '../app-version.js';
import { IS_PUBLIC } from '../auth/auth.constants.js';
import { STEP_UP } from '../auth/step-up.js';
import { PERMISSION } from '../rbac/rbac.js';

const SETTINGS = 'Server Settings › ';

/** The sections of the docs, in the order of the panel's menus. Each controller names its own with @ApiTags. */
const SECTIONS: [name: string, description: string][] = [
  ['My Server', 'The My Server dashboard: overview, history and recent activity'],
  ['Docker', 'Containers, images, volumes, networks, Compose stacks and the engine'],
  ['Virtual Machines', 'VMs, their disks, network cards and snapshots, virtual networks, storage pools and ISO images'],
  ['Files', 'The file manager: browse, read, write, upload, download and share files of the server'],
  ['SMB Shares', 'Samba: shares, users, groups, connections and settings'],
  ['Storage', 'Drives, partitions, filesystems, swap, network drives, encrypted volumes and NFS exports'],
  ['Systems', 'The services Servix itself runs on'],
  ['Tools', 'Command-line tools installed on the server'],
  [`${SETTINGS}System`, 'Hostname, locale, environment, reports and shutdown'],
  [`${SETTINGS}Network`, 'Interfaces, routes, VLANs, bridges and bonds, Wi-Fi, Bluetooth, Tailscale and WireGuard'],
  [`${SETTINGS}DNS`, 'Resolver, DNS servers and the hosts file'],
  [`${SETTINGS}Time`, 'Time zone and clock synchronization'],
  [`${SETTINGS}Users & Groups`, 'Local accounts, groups, sudo and the login policy'],
  [`${SETTINGS}Remote Access`, 'SSH and SFTP: service, settings, keys, sessions, address rules and Fail2ban'],
  [`${SETTINGS}Security`, 'Firewall, Fail2ban, AppArmor, SELinux and security updates'],
  [`${SETTINGS}Certificates`, 'TLS certificates, signing requests, trusted authorities and automatic renewal'],
  [`${SETTINGS}Services`, 'System services: start, stop, start at boot, overrides and new services'],
  [`${SETTINGS}Processes`, 'Running processes: details, signals and priority'],
  [`${SETTINGS}Scheduled Jobs`, 'Cron jobs with their runs and output'],
  [`${SETTINGS}Automation`, 'Versioned server scripts, schedules, execution history and unmanaged system cron jobs'],
  [`${SETTINGS}Packages & Updates`, 'Packages, updates, repositories, signing keys and background tasks'],
  [`${SETTINGS}Boot & Kernel`, 'Bootloader, kernels, boot parameters, modules and UEFI boot order'],
  [`${SETTINGS}Backup & Recovery`, 'Backups and their jobs, RAID, Btrfs, LVM, ZFS and snapshot schedules'],
  [`${SETTINGS}Logs`, 'System, service, container and kernel logs'],
  [`${SETTINGS}Monitoring & Alerts`, 'Alert rules, alert channels and watched services'],
  [`${SETTINGS}Diagnostics`, 'Diagnostic tools and their reports'],
  [`${SETTINGS}Configuration Files`, 'Files under /etc, with the copies kept before each edit'],
  [`${SETTINGS}Terminal`, 'Terminal connections, history and saved commands'],
  [`${SETTINGS}Advanced`, 'Kernel parameters, transparent huge pages and the page cache'],
  [`${SETTINGS}UPS`, 'UPS devices, monitoring, configuration and automatic shutdown'],
  ['AI Chat', 'Conversations with the assistant that runs commands on the server'],
  ['AI Agents', "Install, update and sign in the AI agents' command-line tools on the server"],
  ['Skills', 'Skills installed on the server for every AI agent'],
  ['Profile', 'Your account: profile, preferences, password confirmation (step-up) and API keys'],
  ['Notifications', 'Your notifications, and sending them to Telegram'],
  ['Activity', 'Recent activity'],
  ['Panel Settings', 'The panel itself: company, members, mail server, address, audit log and database copies'],
  ['Servix Connect', 'Multi-server discovery, cryptographic pairing, trust management and read-only remote monitoring'],
  ['Servix Compute', 'Distributed resource pool, contribution policies, atomic reservations, OS enforcement and production protection'],
  ['Updates', 'Servix updates'],
  ['Feedback', 'Feedback to Servix support'],
  ['Sign-in', 'Sign-in methods'],
  ['Onboarding', 'The first account of a new install'],
  ['Health', 'Liveness and readiness'],
];

const FORMAT_EXAMPLES: Record<string, string> = {
  uuid: '0199a0e4-6f1b-7c3e-9d2a-3b5f8e1c4a77',
  email: 'admin@example.com',
  'date-time': '2026-01-31T09:30:00Z',
  uri: 'https://example.com',
};

/** What each handler answers, generated from its TypeScript return type by scripts/openapi-responses.mjs. */
interface Responses {
  operations: Record<string, { body: false } | { body: true; contentType: string; schema: Record<string, unknown> }>;
  schemas: Record<string, Record<string, unknown>>;
}
const RESPONSES = new URL('../../../openapi/responses.json', import.meta.url);

/** An error response, with an example of the error that comes first in its description. */
const problem = (description: string, status: number, code: string, detail: string, more: Record<string, unknown> = {}) => ({
  description,
  content: {
    'application/problem+json': {
      schema: { $ref: '#/components/schemas/Problem' },
      example: { type: `https://techshan.ai/problems/${code.toLowerCase().replace(/_/g, '-')}`, title: STATUS_CODES[status], status, detail, code, ...more, requestId: '3ef7f50b-4894-4299-9f2e-0f8ba774b507' },
    },
  },
});

/** The 403 errors, with what the API says for each. */
const REFUSALS = {
  FORBIDDEN: ['your role does not allow it', 'Your role does not allow this action (server:manage)'],
  AREA_NOT_ALLOWED: ['this part of the server was not given to your account', 'This part of the server was not given to your account. Ask the administrator.'],
  API_KEY_READ_ONLY: ['the key only reads', 'This API key only reads. Make a key with full access for this.'],
  STEP_UP_REQUIRED: ['confirm your password first', 'Confirm your password to continue'],
} as const;

interface Access {
  isPublic: boolean;
  permission?: string;
  stepUp: boolean;
}

/**
 * The OpenAPI document of the API. Request bodies, queries and path parameters come from the Zod schemas
 * given to `zod(...)`, the summaries from `@ApiOperation`, the sections from `@ApiTags`, the responses from the
 * handlers' return types (openapi/responses.json); what a route needs (sign-in, permission, password confirmation)
 * and the errors it can answer are read from its guards' metadata.
 */
export function buildApiDocument(app: NestExpressApplication): OpenAPIObject {
  const builder = new DocumentBuilder()
    .setTitle('Servix API')
    .setVersion(APP_VERSION)
    .setDescription(
      [
        'Every route of the panel. Send an API key (Profile › API Access) as `Authorization: Bearer tsk_…`; a key acts as you, with your role.',
        'A read-only key reads only: it is refused every change, and anything that needs a `…:manage` permission.',
        'A phone app signs in with `POST /api/auth/sign-in/email` (and, with two-factor on, `POST /api/auth/two-factor/verify-totp` with the cookie it was given and `Origin: servix://app`), keeps the `set-auth-token` header of the answer and sends it the same way: `Authorization: Bearer <token>`. Its WebSockets take `?ticket=` from `POST /api/v1/me/socket-ticket`.',
        'Routes marked with step-up also need your password confirmed in the last 3 hours, with the same key: `POST /api/v1/me/step-up` with `{ "password": "…" }`.',
        'Errors are `application/problem+json`, with a `code` to act on.',
      ].join('\n\n'),
    )
    .addBearerAuth({ type: 'http', scheme: 'bearer', description: "An API key (tsk_…), or a phone app's session token (set-auth-token)" })
    .addSecurityRequirements('bearer');
  for (const [name, description] of SECTIONS) builder.addTag(name, description);

  const document = SwaggerModule.createDocument(app, builder.build());
  const responses = JSON.parse(readFileSync(RESPONSES, 'utf8')) as Responses;
  document.components = {
    ...document.components,
    schemas: {
      ...document.components?.schemas,
      ...responses.schemas,
      Problem: {
        type: 'object',
        description: 'RFC 9457 problem details',
        properties: {
          type: { type: 'string', example: 'https://techshan.ai/problems/validation-failed' },
          title: { type: 'string', example: 'Bad Request' },
          status: { type: 'integer', example: 400 },
          detail: { type: 'string', example: 'Letters, digits, . _ - (max 63)' },
          code: { type: 'string', example: 'VALIDATION_FAILED' },
          errors: { type: 'object', description: 'When the input was refused: `fieldErrors` (field → messages) and `formErrors`' },
          requestId: { type: 'string', example: '3ef7f50b-4894-4299-9f2e-0f8ba774b507' },
        },
        required: ['type', 'title', 'status', 'detail', 'code'],
      },
    },
  };

  const access = routeAccess(app);
  for (const methods of Object.values(document.paths)) {
    for (const [method, op] of Object.entries(methods) as [string, Record<string, unknown>][]) {
      // A handler with several paths gets one operationId per path: `HealthController_ready[0]`, `…[1]`.
      const id = (op.operationId as string).replace(/\[\d+\]$/, '');
      describeResponse(op, responses.operations[id]);
      describeAccess(op, method, access.get(id));
    }
  }
  addPatternExamples(document.paths);
  return document;
}

/** Each route's guards' metadata, by Swagger's operationId (`Controller_method`). */
function routeAccess(app: NestExpressApplication): Map<string, Access> {
  const reflector = app.get(Reflector);
  const access = new Map<string, Access>();
  for (const module of app.get(ModulesContainer).values()) {
    for (const wrapper of module.controllers.values()) {
      const controller = wrapper.metatype as (new (...args: never[]) => unknown) | null;
      if (!controller) continue;
      for (const name of Object.getOwnPropertyNames(controller.prototype)) {
        const handler = (controller.prototype as Record<string, unknown>)[name];
        if (name === 'constructor' || typeof handler !== 'function') continue;
        const targets = [handler, controller];
        access.set(`${controller.name}_${name}`, {
          isPublic: reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets) === true,
          permission: reflector.getAllAndOverride<string | undefined>(PERMISSION, targets),
          stepUp: reflector.getAllAndOverride<boolean>(STEP_UP, targets) === true,
        });
      }
    }
  }
  return access;
}

/** The success response's body. A handler that writes its own response (a file, a picture) declares it with @ApiResponse. */
function describeResponse(op: Record<string, unknown>, r: Responses['operations'][string] | undefined): void {
  if (!r) return;
  const responses = (op.responses ?? {}) as Record<string, { description?: string; content?: unknown }>;
  const codes = Object.keys(responses).filter((c) => c.startsWith('2'));
  for (const code of codes.length ? codes : ['200']) {
    const res = (responses[code] ??= {});
    if (res.content) continue;
    if (r.body) res.content = { [r.contentType]: { schema: r.schema } };
    else res.description = 'Success, with no body';
  }
  op.responses = responses;
}

/** What a route needs, in its description, and the errors its guards and validation can answer. */
function describeAccess(op: Record<string, unknown>, method: string, a: Access | undefined): void {
  const responses = (op.responses ?? {}) as Record<string, { description?: string }>;
  for (const r of Object.values(responses)) if (!r.description) r.description = 'Success';
  const validated = !!op.requestBody || ((op.parameters as unknown[] | undefined)?.length ?? 0) > 0;
  if (validated) {
    responses['400'] = problem('`VALIDATION_FAILED`: the input was refused; `errors` says which fields', 400, 'VALIDATION_FAILED', 'Letters, digits, . _ - (max 63)', {
      errors: { formErrors: [], fieldErrors: { name: ['Letters, digits, . _ - (max 63)'] } },
    });
  }

  if (a?.isPublic) {
    op.security = [];
    op.description = 'No sign-in needed.';
  } else {
    const needs: string[] = [];
    const refused: (keyof typeof REFUSALS)[] = [];
    if (!a?.permission) needs.push('Any signed-in account.');
    else {
      needs.push(`Needs the permission \`${a.permission}\`.`);
      refused.push('FORBIDDEN', 'AREA_NOT_ALLOWED');
    }
    if (method !== 'get' || a?.permission?.endsWith(':manage') || (a?.permission?.startsWith('automation:') && a?.permission !== 'automation:read')) {
      needs.push('An API key needs full access.');
      refused.push('API_KEY_READ_ONLY');
    }
    if (a?.stepUp) {
      needs.push('Needs step-up: your password confirmed in the last 3 hours (`POST /api/v1/me/step-up`).');
      refused.push('STEP_UP_REQUIRED');
    }
    if (needs.length) op.description = needs.join(' ');
    responses['401'] = problem('`UNAUTHENTICATED`: no sign-in or API key; `INVALID_API_KEY`: the key is unknown or expired', 401, 'UNAUTHENTICATED', 'Sign in to continue');
    // The example is the refusal a request meets first: the role, then a read-only key, then step-up.
    if (refused.length) responses['403'] = problem(refused.map((c) => `\`${c}\`: ${REFUSALS[c][0]}`).join('; '), 403, refused[0]!, REFUSALS[refused[0]!][1]);
  }
  responses['429'] = problem('`RATE_LIMITED`: too many requests, try again shortly', 429, 'RATE_LIMITED', 'Too many requests — slow down and try again shortly');
  op.responses = responses;
}

/**
 * Swagger UI makes up an example for a string with a pattern from the pattern itself (random text such as
 * "tIDhwobgYN06"). A schema gives a real one with `.meta({ example })`; any other such string shows its
 * format's example, or "string" as a plain string does.
 */
function addPatternExamples(node: unknown): void {
  if (Array.isArray(node)) return node.forEach(addPatternExamples);
  if (!node || typeof node !== 'object') return;
  const s = node as Record<string, unknown>;
  if (s.type === 'string' && typeof s.pattern === 'string' && !['example', 'examples', 'default', 'enum'].some((k) => k in s)) {
    s.example = FORMAT_EXAMPLES[s.format as string] ?? 'string';
  }
  // Two patterns on one string are its allOf; the string's example is theirs.
  for (const [k, v] of Object.entries(s)) if (!(k === 'allOf' && 'example' in s)) addPatternExamples(v);
}
