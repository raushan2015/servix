// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { str } from '../../http.js';
import {
  compatDeleteJob,
  compatImportJobs,
  compatJobRuns,
  compatJobsOverview,
  compatRunJob,
  compatRunOutput,
  compatSaveJob,
  compatSetJobEnabled,
} from '../automations/jobs-compat.js';

/** My Server › Settings › Scheduled Jobs (backed by the unified Automation store). */
export function jobRoutes(): Routes {
  return {
    'GET /v1/jobs': () => compatJobsOverview(),
    'GET /v1/jobs/runs': ({ url }) =>
      compatJobRuns(str(url.searchParams.get('id'), 'id', 64), Number(url.searchParams.get('limit') ?? 20)),
    'GET /v1/jobs/output': ({ url }) =>
      compatRunOutput(str(url.searchParams.get('id'), 'id', 64), str(url.searchParams.get('run'), 'run', 64)),
    'POST /v1/jobs/save': ({ body }) => compatSaveJob(body),
    'POST /v1/jobs/enable': ({ body }) => compatSetJobEnabled(str(body.id, 'id', 64), body.enabled === true),
    'POST /v1/jobs/delete': ({ body }) => compatDeleteJob(str(body.id, 'id', 64)),
    'POST /v1/jobs/run': ({ body }) => compatRunJob(str(body.id, 'id', 64)),
    'POST /v1/jobs/import': ({ body }) => compatImportJobs(body.text),
  };
}
