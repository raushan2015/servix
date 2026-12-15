// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { CertificateInfo } from '@servix/types';
import type { HostTask } from '@servix/types';
import { ChevronDown, Download, Eye, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { HostTaskDialog } from '../../components/host-task-dialog';
import { TextViewerDialog } from '../../components/text-viewer-dialog';
import { useCertFile } from '../api/use-cert-file';
import { useRenewCertificate } from '../api/actions/use-renew-certificate';
import { useFeedback } from '../../use-feedback';
import { t as tr } from '@/lib/i18n';

export function CertificateDetails({ cert }: { cert: CertificateInfo | undefined }) {
  const fb = useFeedback();
  const [viewing, setViewing] = useState(false);
  const [task, setTask] = useState<HostTask | null>(null);
  const { data: file } = useCertFile(cert?.id ?? null);
  const renew = useRenewCertificate();

  if (!cert) return <Panel title={tr('Certificate Details')} subtitle={tr('View detailed information about the selected certificate.')} tight><div className="p-4 text-center text-ink-2">{tr('Select a certificate')}</div></Panel>;

  const row = (label: string, value: React.ReactNode) => (
    <div className="flex text-[0.74rem]">
      <div className="w-[10rem] shrink-0 text-ink-2">{label}</div>
      <div className="min-w-0 flex-1 truncate text-white">{value}</div>
    </div>
  );

  const download = () => {
    if (!file) return;
    const blob = new Blob([file.pem], { type: 'application/x-pem-file' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${cert!.name}.pem`;
    a.click();
    URL.revokeObjectURL(a.href);
    fb.setNotice(tr('Certificate downloaded'));
  };

  return (
    <Panel title={tr('Certificate Details')} subtitle={tr('View detailed information about the selected certificate.')} tight>
      {viewing && file && <TextViewerDialog title={tr('Certificate — {name}', { name: cert.name })} fileName={`${cert.name}.pem`} text={file.pem} onClose={() => setViewing(false)} />}
      {viewing && !file && <TextViewerDialog title={tr('Certificate — {name}', { name: cert.name })} fileName={`${cert.name}.pem`} loading onClose={() => setViewing(false)} />}
      {task && <HostTaskDialog title={task.title} taskId={task.id} onDone={() => setTask(null)} onClose={() => setTask(null)} />}

      <div className="flex min-h-0 flex-1 flex-col px-[0.8rem] py-[0.6rem]">
        <div className="mb-[1rem] flex items-center justify-between">
          <div className="flex h-[2.1rem] w-[18rem] max-lg:max-w-full items-center justify-between rounded-[0.35rem] border border-line bg-panel-2 px-[0.8rem] text-[0.74rem] text-white">
            <span className="truncate">{cert.name}</span>
            <ChevronDown className="h-[0.9rem] w-[0.9rem] text-ink-2" />
          </div>
          <div className={`flex items-center gap-[0.4rem] rounded-full px-[0.6rem] py-[0.15rem] text-[0.7rem] ${cert.status === 'Valid' ? 'bg-green/10 text-green' : cert.status === 'Expiring' ? 'bg-amber/10 text-amber' : 'bg-red/10 text-red'}`}>
            <div className="h-[0.4rem] w-[0.4rem] rounded-full bg-current" />
            {cert.status}
          </div>
        </div>

        <div className="flex flex-col gap-[0.6rem]">
          {row(tr('Domain Name'), cert.name)}
          {row(tr('Issuer'), cert.issuer)}
          {row(tr('Type'), cert.type)}
          {row(tr('Serial Number'), cert.serialNumber)}
          {row(tr('Valid From'), cert.validFrom)}
          {row(tr('Valid To'), cert.validTo)}
          {row(tr('Days Remaining'), tr('{daysRemaining} days', { daysRemaining: cert.daysRemaining }))}
          {row(tr('Subject'), cert.subject)}
          {row(
            tr('SAN (Subject Alt Names)'),
            <div className="flex flex-wrap gap-[0.4rem]">
              {cert.san.map(s => (
                <span key={s} className="rounded-[0.2rem] border border-line bg-panel-2 px-[0.4rem] py-[0.1rem] text-[0.7rem]">
                  {s}
                </span>
              ))}
            </div>
          )}
          {cert.path && row(tr('Stored At'), <span className="font-mono text-[0.68rem]">{cert.path}</span>)}
        </div>

        <div className="mt-auto flex gap-[0.6rem] pt-[1rem]">
          <Btn variant="primary" icon={<Eye className="h-[0.9rem] w-[0.9rem]" />} className="flex-1 justify-center" onClick={() => setViewing(true)}>{tr('View Certificate')}</Btn>
          <Btn icon={<Download className="h-[0.9rem] w-[0.9rem]" />} className="flex-1 justify-center" onClick={download}>{tr('Download (PEM)')}</Btn>
          <Btn
            icon={<RefreshCw className="h-[0.9rem] w-[0.9rem]" />}
            className="flex-1 justify-center"
            onClick={() =>
              renew.mutate(
                { id: cert!.id },
                {
                  onSuccess: (t) => setTask(t),
                  onError: (e: Error) => fb.setError(e.message || tr('Could not renew the certificate')),
                },
              )
            }
          >
            {tr('Renew Now')}
          </Btn>
        </div>
      </div>
    </Panel>
  );
}
