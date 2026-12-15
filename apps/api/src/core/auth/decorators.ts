// Author: RAUSHAN KUMAR CHAUDHARY
import { createParamDecorator, SetMetadata } from '@nestjs/common';
import { currentContext, type AuthedContext } from '../context/request-context.js';
import { IS_PUBLIC } from './auth.constants.js';

/** Skip authentication for a route or controller. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** The authenticated user + active organization (see RequestContext). */
export const Ctx = createParamDecorator((): AuthedContext => currentContext() as AuthedContext);
