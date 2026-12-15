// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { timeSyncOverview } from './sync-overview.js';
import { ntpHistory } from './history.js';

/**
 * My Server › Settings › Time Synchronization. The base /v1/time routes
 * (timeSettings, zones, zone, ntp, servers, sync) live in systemRoutes —
 * those are the real implementations shared with the System page.
 */
export function timeRoutes(): Routes {
  return {
    'GET /v1/time/overview': () => timeSyncOverview(),
    'GET /v1/time/history': () => ntpHistory(),
  };
}
