// Author: RAUSHAN KUMAR CHAUDHARY
import 'reflect-metadata';
import { Injectable, Logger, type OnApplicationBootstrap, type PipeTransform } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants.js';
import { ModulesContainer, Reflector } from '@nestjs/core';
import type { Permission } from '@servix/permissions';
import { REMOTE_OPERATIONS_BY_ID, type RemoteHttpMethod, type RemoteOperationSpec } from '@servix/types';
import { STEP_UP } from '../../../core/auth/step-up.js';
import { badRequest, problem } from '../../../core/errors/problem.js';
import { PERMISSION } from '../../../core/rbac/rbac.js';

const METHOD_BY_ENUM: Record<number, RemoteHttpMethod> = {
  0: 'GET',
  1: 'POST',
  2: 'PUT',
  3: 'DELETE',
  4: 'PATCH',
};

const PARAM_REQUEST = 0;
const PARAM_RESPONSE = 1;
const PARAM_BODY = 3;
const PARAM_QUERY = 4;
const PARAM_PARAM = 5;

interface RouteArgMeta {
  index: number;
  data?: string;
  pipes?: PipeTransform[];
}

interface IndexedHandler {
  instance: Record<string, (...args: unknown[]) => unknown>;
  methodName: string;
  methodPermission: Permission | null;
  methodStepUp: boolean;
  routeArgs: Array<{ kind: number; index: number; data?: string; pipes: PipeTransform[] }>;
}

/**
 * Indexes ONLY explicitly allowlisted controller handlers present in `REMOTE_OPERATIONS`
 * at NestJS bootstrap and executes them in-process under an already-verified delegated `RequestContext`.
 * Rejects any unknown route, arbitrary path, or raw HTTP forwarding attempt.
 */
@Injectable()
export class RemoteOperationDispatcherService implements OnApplicationBootstrap {
  private readonly log = new Logger('RemoteDispatcher');
  private readonly handlers = new Map<string, IndexedHandler>();
  private missingIds: string[] = [];

  constructor(
    private readonly modules: ModulesContainer,
    private readonly reflector: Reflector,
  ) {}

  onApplicationBootstrap(): void {
    const byRouteKey = new Map<string, RemoteOperationSpec>();
    for (const spec of Object.values(REMOTE_OPERATIONS_BY_ID)) {
      if (spec.streaming !== 'none') continue;
      byRouteKey.set(`${spec.method}:${spec.path}`, spec);
    }

    for (const mod of this.modules.values()) {
      for (const wrapper of mod.controllers.values()) {
        const instance = wrapper.instance as Record<string, (...args: unknown[]) => unknown> | null;
        const ctor = wrapper.metatype as (new (...args: unknown[]) => unknown) | undefined;
        if (!instance || !ctor) continue;

        const baseMeta = this.reflector.get<string | string[] | undefined>(PATH_METADATA, ctor);
        const basePath = Array.isArray(baseMeta) ? (baseMeta[0] ?? '') : (baseMeta ?? '');
        const classPermission = this.reflector.get<Permission | undefined>(PERMISSION, ctor) ?? null;
        const classStepUp = Boolean(this.reflector.get<boolean | undefined>(STEP_UP, ctor));

        const proto = Object.getPrototypeOf(instance) as Record<string, unknown>;
        for (const key of Object.getOwnPropertyNames(proto)) {
          if (key === 'constructor' || typeof proto[key] !== 'function') continue;
          const fn = proto[key] as (...args: unknown[]) => unknown;
          const reqMethod = this.reflector.get<number | undefined>(METHOD_METADATA, fn);
          const subMeta = this.reflector.get<string | string[] | undefined>(PATH_METADATA, fn);
          if (reqMethod === undefined || subMeta === undefined) continue;

          const method = METHOD_BY_ENUM[reqMethod];
          if (!method) continue;
          const sub = Array.isArray(subMeta) ? (subMeta[0] ?? '') : subMeta;
          const fullPath =
            '/' +
            [basePath, sub]
              .map((s) => s.replace(/^\/+|\/+$/g, ''))
              .filter(Boolean)
              .join('/');
          const spec = byRouteKey.get(`${method}:${fullPath}`);
          if (!spec) continue;

          const methodPerm = this.reflector.get<Permission | undefined>(PERMISSION, fn) ?? classPermission;
          const methodStepUp = Boolean(this.reflector.get<boolean | undefined>(STEP_UP, fn) || classStepUp);

          const rawArgs = (Reflect.getMetadata(ROUTE_ARGS_METADATA, ctor, key) ?? {}) as Record<
            string,
            RouteArgMeta
          >;
          const routeArgs: IndexedHandler['routeArgs'] = [];
          for (const [k, meta] of Object.entries(rawArgs)) {
            const kind = Number(k.split(':')[0]);
            routeArgs.push({
              kind,
              index: meta.index,
              data: meta.data,
              pipes: Array.isArray(meta.pipes) ? meta.pipes : [],
            });
          }

          this.handlers.set(spec.operationId, {
            instance,
            methodName: key,
            methodPermission: methodPerm,
            methodStepUp,
            routeArgs,
          });
        }
      }
    }

    const expectedJsonOps = [...byRouteKey.values()];
    const missing = expectedJsonOps.filter((s) => !this.handlers.has(s.operationId));
    this.missingIds = missing.map((m) => m.operationId);
    if (missing.length > 0) {
      this.log.warn(
        `Missing controller bindings for ${missing.length} registered operations: ${missing
          .slice(0, 5)
          .map((m) => m.operationId)
          .join(', ')}`,
      );
    } else {
      this.log.log(`Indexed ${this.handlers.size} allowlisted remote operations`);
    }
  }

  getDiagnostics(): { indexedCount: number; missingIds: string[] } {
    return { indexedCount: this.handlers.size, missingIds: [...this.missingIds] };
  }

  getHandlerSecurity(spec: RemoteOperationSpec): { permission: Permission; stepUp: boolean } {
    const handler = this.handlers.get(spec.operationId);
    const permission = (handler?.methodPermission ?? spec.localPermission) as Permission;
    const stepUp = Boolean(spec.stepUp || handler?.methodStepUp);
    return { permission, stepUp };
  }

  async dispatchJson(
    spec: RemoteOperationSpec,
    input: {
      params?: Record<string, string>;
      query?: Record<string, string | number | boolean>;
      body?: unknown;
    },
  ): Promise<unknown> {
    if (spec.streaming !== 'none') {
      throw badRequest('STREAMING_OPERATION', `Operation "${spec.operationId}" must use a streaming endpoint`);
    }
    const handler = this.handlers.get(spec.operationId);
    if (!handler) {
      throw problem(501, 'OPERATION_UNAVAILABLE', `Operation "${spec.operationId}" is not available on this server`);
    }

    const maxIndex = handler.routeArgs.reduce((acc, a) => Math.max(acc, a.index), -1);
    const args: unknown[] = new Array(Math.max(0, maxIndex + 1));

    for (const arg of handler.routeArgs) {
      let value: unknown;
      if (arg.kind === PARAM_PARAM) {
        value = arg.data ? input.params?.[arg.data] : input.params;
        if (value === undefined) {
          throw badRequest('VALIDATION_FAILED', `Missing path parameter "${arg.data ?? 'param'}"`);
        }
      } else if (arg.kind === PARAM_QUERY) {
        const qObj = input.query ?? {};
        value = arg.data ? qObj[arg.data] : qObj;
      } else if (arg.kind === PARAM_BODY) {
        const bObj = input.body ?? {};
        value =
          arg.data && typeof bObj === 'object' && bObj !== null
            ? (bObj as Record<string, unknown>)[arg.data]
            : bObj;
      } else if (arg.kind === PARAM_REQUEST || arg.kind === PARAM_RESPONSE) {
        throw badRequest('STREAMING_OPERATION', `Operation "${spec.operationId}" requires direct streaming I/O`);
      } else {
        throw problem(500, 'UNSUPPORTED_ARG_TYPE', `Unsupported parameter metadata kind ${arg.kind}`);
      }

      const metatypeType = arg.kind === PARAM_PARAM ? 'param' : arg.kind === PARAM_QUERY ? 'query' : 'body';
      for (const pipe of arg.pipes) {
        if (pipe && typeof pipe.transform === 'function') {
          value = await pipe.transform(value, { type: metatypeType, data: arg.data });
        }
      }
      args[arg.index] = value;
    }

    const res = await handler.instance[handler.methodName]!(...args);
    return res === undefined ? { ok: true } : res;
  }
}
