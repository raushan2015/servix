// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationSummary } from '@servix/types';
import {
  Bell,
  Calendar,
  Code2,
  Copy,
  History,
  KeyRound,
  MoreHorizontal,
  Play,
  Rocket,
  Save,
  Settings2,
  ShieldAlert,
  Square,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '@/features/server/settings/components/btn';
import { Badge } from '@/features/server/settings/components/status-dot';
import { t } from '@/lib/i18n';

export type WorkspaceSubTab = 'script' | 'schedule' | 'execution' | 'variables' | 'notifications' | 'versions';

export function WorkspaceHeader({
  name,
  summary,
  dirty,
  saving,
  publishing,
  running,
  activeRunId,
  subTab,
  canEdit,
  canPublish,
  canRun,
  onNameChange,
  onToggleEnabled,
  onSaveDraft,
  onPublish,
  onRunNow,
  onRunBackground,
  onStopRun,
  onDuplicate,
  onDelete,
  onSubTabChange,
}: {
  name: string;
  summary: AutomationSummary;
  dirty: boolean;
  saving: boolean;
  publishing: boolean;
  running: boolean;
  activeRunId: string | null;
  subTab: WorkspaceSubTab;
  canEdit: boolean;
  canPublish: boolean;
  canRun: boolean;
  onNameChange: (name: string) => void;
  onToggleEnabled: (enabled: boolean) => void;
  onSaveDraft: () => void;
  onPublish: () => void;
  onRunNow: () => void;
  onRunBackground: () => void;
  onStopRun: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onSubTabChange: (tab: WorkspaceSubTab) => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);

  const subTabs: { id: WorkspaceSubTab; label: string; icon: typeof Code2 }[] = [
    { id: 'script', label: t('Script'), icon: Code2 },
    { id: 'schedule', label: t('Schedule'), icon: Calendar },
    { id: 'execution', label: t('Settings'), icon: Settings2 },
    { id: 'variables', label: t('Variables & Secrets'), icon: KeyRound },
    { id: 'notifications', label: t('Notifications'), icon: Bell },
    { id: 'versions', label: t('History & Versions'), icon: History },
  ];

  return (
    <div className="border-b border-line bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-[0.6rem] px-[0.9rem] py-[0.65rem]">
        <div className="flex min-w-0 flex-1 items-center gap-[0.55rem]">
          <label htmlFor="automation-name-input" className="shrink-0 text-[0.74rem] text-muted">
            {t('Script Name')}
          </label>
          <input
            id="automation-name-input"
            type="text"
            value={name}
            disabled={!canEdit}
            onChange={(e) => onNameChange(e.target.value)}
            maxLength={80}
            className="h-[2rem] min-w-[10rem] flex-1 rounded-[0.4rem] border border-line-strong bg-field px-[0.65rem] text-[0.8rem] font-medium text-white focus:border-brand focus:outline-none disabled:opacity-60"
          />
          <div className="hidden items-center gap-[0.35rem] xl:flex">
            {summary.publishedVersion !== null ? (
              <Badge tone="blue">{t('v{v} Published', { v: summary.publishedVersion })}</Badge>
            ) : (
              <Badge tone="purple">{t('Unpublished Draft')}</Badge>
            )}
            {(dirty || summary.hasDraftChanges) && <Badge tone="amber">{t('Draft changes')}</Badge>}
            {summary.privileged && (
              <Badge tone="amber">
                <span className="inline-flex items-center gap-[0.2rem]">
                  <ShieldAlert className="h-[0.7rem] w-[0.7rem]" /> root
                </span>
              </Badge>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-[0.45rem]">
          {summary.publishedVersion !== null && (
            <div className="flex items-center gap-[0.4rem] pr-[0.25rem]">
              <Toggle
                checked={summary.enabled}
                disabled={!canPublish}
                onChange={onToggleEnabled}
                label={t('Enabled')}
              />
              <span className="text-[0.74rem] font-medium text-ink">
                {summary.enabled ? t('Enabled') : t('Disabled')}
              </span>
            </div>
          )}

          {activeRunId && canRun ? (
            <Btn variant="danger" size="sm" icon={<Square className="h-[0.78rem] w-[0.78rem]" />} onClick={onStopRun}>
              {t('Stop Run')}
            </Btn>
          ) : (
            canRun &&
            summary.publishedVersion !== null && (
              <Btn
                variant="outline"
                size="sm"
                disabled={running}
                icon={<Play className="h-[0.78rem] w-[0.78rem] text-green" />}
                onClick={onRunNow}
              >
                {t('Run Now')}
              </Btn>
            )
          )}

          {canEdit && (
            <Btn
              variant="outline"
              size="sm"
              disabled={saving || !dirty}
              icon={<Save className="h-[0.78rem] w-[0.78rem]" />}
              onClick={onSaveDraft}
            >
              {saving ? t('Saving...') : t('Save Draft')}
            </Btn>
          )}

          {canPublish && (
            <Btn
              variant="primary"
              size="sm"
              disabled={publishing}
              icon={<Rocket className="h-[0.78rem] w-[0.78rem]" />}
              onClick={onPublish}
            >
              {publishing ? t('Publishing...') : t('Publish')}
            </Btn>
          )}

          <div className="relative">
            <Btn
              variant="outline"
              size="sm"
              aria-label={t('More automation actions')}
              onClick={() => setMoreOpen((o) => !o)}
              icon={<MoreHorizontal className="h-[0.85rem] w-[0.85rem]" />}
            />
            {moreOpen && (
              <div
                role="menu"
                className="absolute top-[2.1rem] right-0 z-30 w-[11rem] rounded-[0.45rem] border border-line-strong bg-panel py-[0.25rem] shadow-xl"
              >
                {canRun && summary.publishedVersion !== null && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreOpen(false);
                      onRunBackground();
                    }}
                    className="flex w-full items-center gap-[0.45rem] px-[0.7rem] py-[0.4rem] text-left text-[0.74rem] text-ink hover:bg-panel-2"
                  >
                    <Play className="h-[0.8rem] w-[0.8rem] text-brand-2" /> {t('Run in Background')}
                  </button>
                )}
                {canEdit && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreOpen(false);
                      onDuplicate();
                    }}
                    className="flex w-full items-center gap-[0.45rem] px-[0.7rem] py-[0.4rem] text-left text-[0.74rem] text-ink hover:bg-panel-2"
                  >
                    <Copy className="h-[0.8rem] w-[0.8rem]" /> {t('Duplicate as Draft')}
                  </button>
                )}
                {canPublish && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreOpen(false);
                      onDelete();
                    }}
                    className="flex w-full items-center gap-[0.45rem] px-[0.7rem] py-[0.4rem] text-left text-[0.74rem] text-red hover:bg-red/10"
                  >
                    <Trash2 className="h-[0.8rem] w-[0.8rem]" /> {t('Delete Automation')}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div role="tablist" aria-label={t('Automation configuration tabs')} className="flex items-center gap-[0.2rem] overflow-x-auto px-[0.9rem]">
        {subTabs.map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSubTabChange(item.id)}
              className={`inline-flex items-center gap-[0.4rem] border-b-2 px-[0.75rem] py-[0.52rem] text-[0.76rem] font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'border-purple text-white'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              <Icon className="h-[0.85rem] w-[0.85rem]" />
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
