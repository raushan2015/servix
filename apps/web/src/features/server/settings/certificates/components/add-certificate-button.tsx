// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '../../components/btn';
import { HostTaskDialog } from '../../components/host-task-dialog';
import { useFeedback } from '../../use-feedback';
import { useImportCertificate } from '../api/actions/use-import-certificate';
import { useRequestCertificate } from '../api/actions/use-request-certificate';
import { t as tr } from '@/lib/i18n';

/** Add a certificate: import a PEM found elsewhere, or request one with certbot. */
export function AddCertificateButton() {
  const fb = useFeedback();
  const importCert = useImportCertificate();
  const requestCert = useRequestCertificate();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'import' | 'request'>('import');
  const [name, setName] = useState('');
  const [pem, setPem] = useState('');
  const [domains, setDomains] = useState('');
  const [email, setEmail] = useState('');
  const [task, setTask] = useState<HostTask | null>(null);

  const close = () => {
    setOpen(false);
    setName('');
    setPem('');
    setDomains('');
    setEmail('');
  };

  return (
    <>
      {open && (
        <Dialog
          title={tr('Add Certificate')}
          subtitle={tr("Import an existing PEM from this host, or request a new one with the host's ACME client.")}
          width="44rem"
          onClose={close}
          footer={
            <div className="flex justify-end gap-[0.5rem]">
              <Btn onClick={close}>{tr('Cancel')}</Btn>
              <Btn
                variant="primary"
                disabled={mode === 'import' ? !pem.includes('BEGIN CERTIFICATE') : !domains.trim()}
                onClick={() => {
                  if (mode === 'import') {
                    importCert.mutate(
                      { name: name || undefined, pem },
                      {
                        onSuccess: () => {
                          fb.setNotice(tr('Certificate imported'));
                          close();
                        },
                        onError: (e: Error) => fb.setError(e.message || tr('Import failed')),
                      },
                    );
                  } else {
                    const list = domains.split(/[\n,]/).map((d) => d.trim()).filter(Boolean);
                    requestCert.mutate(
                      { domains: list, email: email || undefined, challenge: 'http-01' },
                      {
                        onSuccess: (t) => {
                          setTask(t);
                          close();
                        },
                        onError: (e: Error) => fb.setError(e.message || tr('Request failed')),
                      },
                    );
                  }
                }}
              >
                {mode === 'import' ? tr('Import') : tr('Request Certificate')}
              </Btn>
            </div>
          }
        >
          <div className="flex flex-col gap-[0.8rem]">
            <div className="flex gap-[0.4rem]">
              {(['import', 'request'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`rounded-[0.35rem] border px-[0.8rem] py-[0.35rem] text-[0.78rem] ${mode === m ? 'border-brand bg-brand/15 text-white' : 'border-line bg-panel-2 text-ink'}`}
                >
                  {m === 'import' ? tr('Import PEM') : tr('Request (Let’s Encrypt)')}
                </button>
              ))}
            </div>

            {mode === 'import' ? (
              <>
                <label className="text-[0.74rem] text-ink-2">
                  {tr('Name (stored under /etc/servix/certs)')}
                  <input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('my-server')} className="mt-[0.25rem] flex h-[1.9rem] w-full rounded-[0.35rem] border border-line bg-panel-2 px-[0.6rem] text-[0.76rem] text-white" />
                </label>
                <label className="text-[0.74rem] text-ink-2">
                  {tr('Certificate (PEM — leaf first, chain may follow)')}
                  <textarea
                    value={pem}
                    onChange={(e) => setPem(e.target.value)}
                    placeholder={tr('-----BEGIN CERTIFICATE-----…')}
                    rows={8}
                    className="mt-[0.25rem] w-full rounded-[0.35rem] border border-line bg-panel-2 px-[0.6rem] py-[0.4rem] font-mono text-[0.68rem] text-white"
                  />
                </label>
              </>
            ) : (
              <>
                <label className="text-[0.74rem] text-ink-2">
                  {tr('Domains (one per line)')}
                  <textarea
                    value={domains}
                    onChange={(e) => setDomains(e.target.value)}
                    placeholder={'example.com\nwww.example.com'}
                    rows={3}
                    className="mt-[0.25rem] w-full rounded-[0.35rem] border border-line bg-panel-2 px-[0.6rem] py-[0.4rem] font-mono text-[0.68rem] text-white"
                  />
                </label>
                <label className="text-[0.74rem] text-ink-2">
                  {tr('Email (certbot account)')}
                  <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder={tr('admin@example.com')} className="mt-[0.25rem] flex h-[1.9rem] w-full rounded-[0.35rem] border border-line bg-panel-2 px-[0.6rem] text-[0.76rem] text-white" />
                </label>
                <p className="text-[0.7rem] text-ink-2">{tr('certbot runs on the host with the HTTP-01 challenge (port 80 must be reachable).')}</p>
              </>
            )}
          </div>
        </Dialog>
      )}
      {task && <HostTaskDialog title={task.title} taskId={task.id} onDone={() => setTask(null)} onClose={() => setTask(null)} />}

      <Btn variant="primary" icon={<Plus className="h-[0.9rem] w-[0.9rem]" />} onClick={() => setOpen(true)}>
        {tr('Add Certificate')}
      </Btn>
    </>
  );
}
