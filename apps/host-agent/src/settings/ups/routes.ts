// Author: RAUSHAN KUMAR CHAUDHARY
import {
  upsGlobalSettingsSchema,
  upsOverviewQuerySchema,
  upsQuickActionSchema,
  upsRemoveDeviceSchema,
  upsSaveDeviceSchema,
} from '@servix/validation';
import { AgentError, type Routes } from '../../http.js';
import {
  discoverDevices,
  executeUpsAction,
  getUpsOverview,
  removeUpsDevice,
  saveGlobalSettings,
  saveUpsDevice,
} from './nut.js';
function parse<T>(
  schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false } },
  value: unknown,
): T {
  const result = schema.safeParse(value);
  if (!result.success)
    throw new AgentError(400, 'INVALID_INPUT', 'Invalid UPS settings. Check the submitted fields.');
  return result.data;
}
export function upsRoutes(): Routes {
  return {
    'GET /v1/ups': ({ url }) => {
      const q = parse(upsOverviewQuerySchema, Object.fromEntries(url.searchParams));
      return getUpsOverview(q.deviceId, q.timeRange);
    },
    'GET /v1/ups/discover': () => discoverDevices(),
    'POST /v1/ups/save': ({ body }) => saveUpsDevice(parse(upsSaveDeviceSchema, body)),
    'POST /v1/ups/remove': ({ body }) => removeUpsDevice(parse(upsRemoveDeviceSchema, body).id),
    'POST /v1/ups/action': ({ body }) => executeUpsAction(parse(upsQuickActionSchema, body)),
    'POST /v1/ups/global': ({ body }) => saveGlobalSettings(parse(upsGlobalSettingsSchema, body)),
  };
}
