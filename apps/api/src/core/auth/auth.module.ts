// Author: RAUSHAN KUMAR CHAUDHARY
import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { StepUpGuard, StepUpService } from './step-up.js';
import { OriginGuard } from '../http/origin.guard.js';
import { RateLimitGuard } from '../http/rate-limit.guard.js';
import { PermissionGuard } from '../rbac/rbac.js';
import { AUTH } from './auth.constants.js';
import { AuthGuard } from './auth.guard.js';
import { AuthRuntime } from './auth-runtime.js';
import { SocketAuth } from './socket-auth.js';

@Global()
@Module({
  providers: [
    AuthRuntime,
    { provide: AUTH, inject: [AuthRuntime], useFactory: (runtime: AuthRuntime) => runtime.start() },
    // Order matters: the page it comes from → authenticate → authorize → rate limit.
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
    { provide: APP_GUARD, useClass: StepUpGuard },
    StepUpService,
    SocketAuth,
    { provide: APP_GUARD, useClass: RateLimitGuard },
  ],
  exports: [AUTH, StepUpService, SocketAuth],
})
export class AuthModule {}
