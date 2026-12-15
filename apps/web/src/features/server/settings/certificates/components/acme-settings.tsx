// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AcmeSettings as AcmeSettingsType, HostTask } from '@servix/types';
import { useState } from 'react';
import { Check, List } from 'lucide-react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { HostTaskDialog } from '../../components/host-task-dialog';
import { TextViewerDialog } from '../../components/text-viewer-dialog';
import { useFeedback } from '../../use-feedback';
import { useSetAcmeEnabled } from '../api/actions/use-set-acme-enabled';
import { useRequestCertificate } from '../api/actions/use-request-certificate';
import { useAcmeLogs } from '../api/use-acme-logs';
import { t as tr } from '@/lib/i18n';

export function AcmeSettings({ acme }: { acme: AcmeSettingsType | undefined }) {
  const fb = useFeedback();
  const setEnabled = useSetAcmeEnabled();
  const request = useRequestCertificate();
  const { data: logs } = useAcmeLogs();
  const [task, setTask] = useState<HostTask | null>(null);
  const [viewingLogs, setViewingLogs] = useState(false);
  // null = not typed in yet: show what the host has (it arrives after the first render).
  const [domainsDraft, setDomains] = useState<string | null>(null);
  const [emailDraft, setEmail] = useState<string | null>(null);

  if (!acme) return null;
  const domains = domainsDraft ?? acme.domains.join('\n');
  const email = emailDraft ?? (acme.email !== 'Not configured' ? acme.email : '');

  return (
    <Panel
      title={tr("ACME / Let's Encrypt")}
      subtitle={acme.installed === false ? tr('certbot is not installed on this server — install it under Packages & Updates.') : tr("Automatic certificates via the host's ACME client (certbot).{v1}", { v1: acme.schedule ? ` Renewals: ${acme.schedule}.` : '' })}
      tight
      actions={
        <div className="flex items-center gap-[0.5rem] text-[0.74rem]">
          <span className={acme.enabled ? 'text-green' : 'text-ink-2'}>{acme.enabled ? tr('Enabled') : tr('Disabled')}</span>
          <Toggle
            checked={acme.enabled}
            onChange={(on: boolean) =>
              setEnabled.mutate(
                { enabled: on },
                {
                  onSuccess: () => fb.setNotice(on ? tr('Automatic renewal switched on') : tr('Automatic renewal switched off')),
                  onError: (e: Error) => fb.setError(e.message || tr('Could not change the ACME setting')),
                },
              )
            }
            label={tr('Enable ACME')}
          />
        </div>
      }
    >
      {task && <HostTaskDialog title={task.title} taskId={task.id} onDone={() => setTask(null)} onClose={() => setTask(null)} />}
      {viewingLogs && (
        <TextViewerDialog
          title={tr('ACME / certbot activity')}
          fileName="certbot-activity.txt"
          text={(logs ?? []).map((l) => `${l.at ? new Date(l.at).toLocaleString() : ''} ${l.message}`).join('\n') || tr('No ACME activity recorded on this host.')}
          onClose={() => setViewingLogs(false)}
        />
      )}

      <div className="flex min-h-0 flex-1 flex-col px-[0.8rem] py-[0.8rem]">
        <div className="flex flex-col gap-[0.8rem]">
          <div className="flex items-center text-[0.74rem]">
            <div className="w-[7rem] text-ink-2">{tr('Email Address')}</div>
            <input
              className="flex h-[1.9rem] flex-1 items-center rounded-[0.35rem] border border-line bg-panel-2 px-[0.6rem] text-white"
              value={email}
              placeholder={tr('certbot account email')}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="flex items-center text-[0.74rem]">
            <div className="w-[7rem] text-ink-2">{tr('Challenge Type')}</div>
            <div className="flex h-[1.9rem] flex-1 items-center rounded-[0.35rem] border border-line bg-panel-2 px-[0.6rem] text-white">
              {tr('{challengeType} (standalone)', { challengeType: acme.challengeType })}
            </div>
          </div>

          <div className="flex items-start text-[0.74rem]">
            <div className="mt-[0.4rem] w-[7rem] text-ink-2">{tr('Domains')}</div>
            <textarea
              className="min-h-[2.2rem] flex-1 rounded-[0.35rem] border border-line bg-panel-2 px-[0.6rem] py-[0.3rem] font-mono text-[0.7rem] text-white"
              value={domains}
              placeholder={'example.com\nwww.example.com'}
              onChange={(e) => setDomains(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-[1rem] flex gap-[0.6rem]">
          <Btn
            variant="primary"
            icon={<Check className="h-[0.9rem] w-[0.9rem]" />}
            className="flex-1 justify-center"
            onClick={() => {
              const list = domains.split('\n').map((d) => d.trim()).filter(Boolean);
              if (!list.length) return fb.setError(tr('Enter at least one domain'));
              request.mutate(
                { domains: list, email: email || undefined, challenge: 'http-01' },
                {
                  onSuccess: (t) => setTask(t),
                  onError: (e: Error) => fb.setError(e.message || tr('Could not request the certificate')),
                },
              );
            }}
          >
            {tr('Request / Renew Certificate')}
          </Btn>
          <Btn icon={<List className="h-[0.9rem] w-[0.9rem]" />} className="w-[8rem] justify-center" onClick={() => setViewingLogs(true)}>
            {tr('View Logs')}
          </Btn>
        </div>
      </div>
    </Panel>
  );
}
