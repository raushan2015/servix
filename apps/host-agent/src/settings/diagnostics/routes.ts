// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import type { Overview } from '../../overview.js';
import type { History } from '../../history.js';
import { getDiagnosticsOverview, runAllDiagnostics, runDiagnosticTool } from './overview.js';
import { listReports, readReport } from './checks.js';

export function diagnosticsRoutes(overview: Overview, history: History): Routes {
  return {
    'GET /v1/diagnostics': () => getDiagnosticsOverview(overview, history),
    'GET /v1/diagnostics/reports': () => listReports(),
    'GET /v1/diagnostics/report': ({ url }) => readReport(String(url.searchParams.get('id') ?? '')),
    'POST /v1/diagnostics/run-all': () => runAllDiagnostics(),
    'POST /v1/diagnostics/tool': ({ body }) => runDiagnosticTool(String(body.tool ?? '')),
  };
}
