// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { daemonReload, serviceAction, serviceCommand, setStartup } from './actions.js';
import { createService, deleteService } from './custom.js';
import { serviceDetail, servicesOverview } from './list.js';
import { serviceLogs } from './logs.js';
import { readOverride, writeOverride } from './override.js';

/** My Server › Settings › Services. */
export function serviceRoutes(): Routes {
  return {
    'GET /v1/services': () => servicesOverview(),
    'GET /v1/services/detail': ({ url }) => serviceDetail(url.searchParams.get('name')),
    'GET /v1/services/logs': ({ url }) => serviceLogs(url.searchParams.get('name'), url.searchParams.get('lines')),
    'GET /v1/services/override': ({ url }) => readOverride(url.searchParams.get('name')),
    'POST /v1/services/override': ({ body }) => writeOverride(body),
    'POST /v1/services/action': ({ body }) => serviceAction(body),
    'POST /v1/services/startup': ({ body }) => setStartup(body),
    'POST /v1/services/command': ({ body }) => serviceCommand(body),
    'POST /v1/services/daemon-reload': () => daemonReload(),
    'POST /v1/services/create': ({ body }) => createService(body),
    'POST /v1/services/delete': ({ body }) => deleteService(body.name),
  };
}
