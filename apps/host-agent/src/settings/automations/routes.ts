// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { str } from '../../http.js';
import {
  deletePublishedAutomation,
  getAutomationCapabilitiesAction,
  getAutomationHostDetail,
  getAutomationsOverview,
  getCompletionEventsAction,
  getSystemJobsAction,
  listAutomationRunsAction,
  preflightAutomationAction,
  publishAutomation,
  readAutomationLogAction,
  runAutomationAction,
  setAutomationEnabled,
  stopRunAction,
} from './actions.js';
import { exportAutomationBackup, restoreAutomationBackup, type AutomationBackupBundle } from './backup.js';
import { migrateLegacyScheduledJobs } from './migrate.js';
import { deleteHostSecret, setHostSecret } from './secrets.js';

/** Settings › System & Maintenance › Automation (host-agent boundary). */
export function automationRoutes(): Routes {
  return {
    'GET /v1/automations': () => getAutomationsOverview(),
    'GET /v1/automations/detail': ({ url }) =>
      getAutomationHostDetail(
        str(url.searchParams.get('id'), 'id', 64),
        url.searchParams.get('includeSource') === 'true',
      ),
    'GET /v1/automations/runs': ({ url }) =>
      listAutomationRunsAction({
        automationId: url.searchParams.get('automationId') || undefined,
        status: url.searchParams.get('status') || undefined,
        limit: url.searchParams.get('limit') ? Number(url.searchParams.get('limit')) : undefined,
        cursor: url.searchParams.get('cursor') || undefined,
      }),
    'GET /v1/automations/log': ({ url }) =>
      readAutomationLogAction({
        runId: str(url.searchParams.get('runId'), 'runId', 64),
        automationId: url.searchParams.get('automationId') || undefined,
        offset: url.searchParams.get('offset') ? Number(url.searchParams.get('offset')) : 0,
        limit: url.searchParams.get('limit') ? Number(url.searchParams.get('limit')) : 65_536,
      }),
    'GET /v1/automations/capabilities': () => getAutomationCapabilitiesAction(),
    'GET /v1/automations/system-jobs': () => getSystemJobsAction(),
    'GET /v1/automations/events': ({ url }) =>
      getCompletionEventsAction(
        Number(url.searchParams.get('after') ?? 0),
        Number(url.searchParams.get('limit') ?? 100),
      ),
    'POST /v1/automations/preflight': ({ body }) => preflightAutomationAction(body),
    'POST /v1/automations/publish': ({ body }) => publishAutomation(body),
    'POST /v1/automations/enable': ({ body }) =>
      setAutomationEnabled(str(body.id, 'id', 64), body.enabled === true),
    'POST /v1/automations/run': ({ body }) => runAutomationAction(body),
    'POST /v1/automations/stop': ({ body }) => stopRunAction(body),
    'POST /v1/automations/delete': ({ body }) => deletePublishedAutomation(str(body.id, 'id', 64)),
    'POST /v1/automations/migrate': () => migrateLegacyScheduledJobs(),
    'POST /v1/automations/secrets/set': ({ body }) =>
      setHostSecret(str(body.secretId, 'secretId', 64), str(body.value, 'value', 32_768)),
    'POST /v1/automations/secrets/delete': ({ body }) => deleteHostSecret(str(body.secretId, 'secretId', 64)),
    'GET /v1/automations/backup': () => exportAutomationBackup(),
    'POST /v1/automations/restore': ({ body }) => restoreAutomationBackup(body as unknown as AutomationBackupBundle),
  };
}
