// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { SettingsActivityRow } from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';

type Meta = Record<string, unknown>;
const RULES: Record<string, (m: Meta) => Omit<SettingsActivityRow, 'id' | 'createdAt'>> = {
  'organization.updated': () => ({ title: 'Settings updated', detail: 'Company profile changed', kind: 'settings' }),
  'settings.updated': (m) => ({ title: 'Settings updated', detail: `${String(m.section ?? 'General')} settings changed`.replace(/^\w/, (c) => c.toUpperCase()), kind: 'settings' }),
  'organization.created': () => ({ title: 'Organization created', detail: null, kind: 'settings' }),
  'api_key.created': (m) => ({ title: 'API key created', detail: String(m.name ?? ''), kind: 'key' }),
  'api_key.revoked': (m) => ({ title: 'API key revoked', detail: String(m.name ?? ''), kind: 'key' }),
  'integration.connected': (m) => ({ title: 'Integration connected', detail: String(m.name ?? ''), kind: 'module' }),
  'integration.updated': (m) => ({ title: m.secretChanged ? 'API key regenerated' : 'Integration updated', detail: `${String(m.name ?? '')} integration`, kind: 'key' }),
  'integration.disconnected': (m) => ({ title: 'Integration disconnected', detail: String(m.name ?? ''), kind: 'module' }),
  'backup.exported': (m) => ({ title: 'Settings exported', detail: `${String(m.records ?? 0)} records`, kind: 'backup' }),
  'cache.cleared': () => ({ title: 'Cache cleared', detail: 'Read caches rebuilt on next load', kind: 'settings' }),
  'user.data_exported': () => ({ title: 'Personal data exported', detail: null, kind: 'security' }),
  'analytics.exported': (m) => ({ title: 'Analytics exported', detail: `${String(m.from)} → ${String(m.to)}`, kind: 'settings' }),
};

/** GET /settings/activity — Recent Activity on the Settings hub: configuration changes from the audit log (sign-ins are left out). */
@Injectable()
export class SettingsActivityQuery {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async run(limit: number): Promise<SettingsActivityRow[]> {
    const rows = await this.db.auditLog.findMany({ where: { action: { in: Object.keys(RULES) } }, orderBy: { createdAt: 'desc' }, take: limit });
    return rows.map((r) => ({ id: r.id, createdAt: r.createdAt.toISOString(), ...RULES[r.action]!((r.metadata ?? {}) as Meta) }));
  }
}
