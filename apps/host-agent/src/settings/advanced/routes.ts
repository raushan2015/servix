// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { advancedOverview, dropCaches, forgetKernelParam, resetKernelParams, setKernelParams, setThp } from './kernel.js';

/** My Server › Settings › Advanced: kernel parameters (sysctl), huge pages and the page cache. */
export function advancedRoutes(): Routes {
  return {
    'GET /v1/advanced': () => advancedOverview(),
    'POST /v1/advanced/params': ({ body }) => setKernelParams(body),
    'POST /v1/advanced/params/remove': ({ body }) => forgetKernelParam(body.key),
    'POST /v1/advanced/reset': () => resetKernelParams(),
    'POST /v1/advanced/thp': ({ body }) => setThp(body.mode),
    'POST /v1/advanced/cache/clear': () => dropCaches(),
  };
}
