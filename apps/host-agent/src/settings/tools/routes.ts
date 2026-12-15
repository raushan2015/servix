// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { installTools } from './actions.js';
import { toolsOverview } from './overview.js';

/** My Server › Settings › Server Tools: what is installed, and installing the ticked ones. */
export function toolRoutes(): Routes {
  return {
    'GET /v1/tools': () => toolsOverview(),
    'POST /v1/tools/install': ({ body }) => installTools(body),
  };
}
