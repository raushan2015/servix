// Author: RAUSHAN KUMAR CHAUDHARY
export interface Finding {
  item: string;
  status: 'ok' | 'warn' | 'fail';
  detail: string;
}

export interface DiagnosticToolRun {
  ok: boolean;
  id: string;
  findings: Finding[];
  tool?: string;
}

export type ToolResult = DiagnosticToolRun;

export const DIAGNOSTIC_TOOLS = ['system', 'hardware', 'network', 'storage', 'service', 'performance'] as const;
export type DiagnosticTool = (typeof DIAGNOSTIC_TOOLS)[number];
