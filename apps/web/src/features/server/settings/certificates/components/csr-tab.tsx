// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Check, Eye, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { TextViewerDialog } from '../../components/text-viewer-dialog';
import { useFeedback } from '../../use-feedback';
import { useDeleteCertificateRequest } from '../api/actions/use-delete-certificate-request';
import { useCertificateRequests } from '../api/queries';
import { useCsrFile } from '../api/use-csr-file';
import { DANGER_BTN, ICON_BTN } from './field-styles';
import { NewCsrDialog } from './new-csr-dialog';
import { t } from '@/lib/i18n';

const KEY = { 'rsa-2048': 'RSA 2048', 'rsa-4096': 'RSA 4096', 'ec-p256': 'ECDSA P-256' } as const;

/** Signing requests made on this server, for certificates bought from a commercial or company CA. */
export function CsrTab() {
  const fb = useFeedback();
  const { data, isLoading, error } = useCertificateRequests(true);
  const remove = useDeleteCertificateRequest();
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const file = useCsrFile(viewing);
  const rows = data ?? [];
  const shown = rows.find((r) => r.id === viewing);

  return (
    <Panel
      title={t('Certificate Signing Requests (CSR)')}
      subtitle={t('Make a private key and a request on this server, send the request to your certificate authority, then import the certificate it returns.')}
      tight
      actions={
        <Btn variant="primary" icon={<Plus className="h-[0.9rem] w-[0.9rem]" />} onClick={() => setCreating(true)}>
          {t('New Request')}
        </Btn>
      }
    >
      {creating && (
        <NewCsrDialog
          onClose={() => setCreating(false)}
          onCreated={(r) => {
            setCreating(false);
            setViewing(r.id);
          }}
        />
      )}
      {viewing && (
        <TextViewerDialog
          title={t('Signing request — {v1}', { v1: shown?.commonName ?? viewing })}
          subtitle={shown ? t('Request: {csrPath} · private key (stays on the server): {keyPath}', { csrPath: shown.csrPath, keyPath: shown.keyPath }) : undefined}
          fileName={`${viewing}.csr`}
          text={file.data?.pem}
          loading={file.isLoading}
          error={file.error ? (file.error as Error).message : undefined}
          onClose={() => setViewing(null)}
        />
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-[0.74rem]">
          <thead className="sticky top-0 border-b border-line bg-panel text-[0.72rem] text-ink">
            <tr>
              <th className="w-[2.5rem] px-[0.6rem] py-[0.45rem] font-medium">#</th>
              <th className="py-[0.45rem] font-medium">{t('Common Name')}</th>
              <th className="py-[0.45rem] font-medium">{t('Other Names')}</th>
              <th className="py-[0.45rem] font-medium">{t('Organization')}</th>
              <th className="py-[0.45rem] font-medium">{t('Key')}</th>
              <th className="py-[0.45rem] font-medium">{t('Created')}</th>
              <th className="py-[0.45rem] font-medium">{t('Private Key')}</th>
              <th className="px-[0.6rem] py-[0.45rem] text-right font-medium">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="py-[1.2rem] text-center text-ink-2">
                  {isLoading ? t('Reading requests…') : error ? (error as Error).message : t('No signing requests yet — create one with New Request.')}
                </td>
              </tr>
            )}
            {rows.map((r, i) => (
              <tr key={r.id} className="hover:bg-white/5">
                <td className="px-[0.6rem] py-[0.4rem] text-ink-2">{i + 1}</td>
                <td className="py-[0.4rem] text-white">{r.commonName}</td>
                <td className="max-w-[18rem] truncate py-[0.4rem] text-ink" title={r.san.filter((s) => s !== r.commonName).join(', ')}>{r.san.filter((s) => s !== r.commonName).join(', ') || '—'}</td>
                <td className="py-[0.4rem] text-ink">{r.organization || '—'}</td>
                <td className="py-[0.4rem] text-ink">{KEY[r.key]}</td>
                <td className="py-[0.4rem] text-ink-2">{new Date(r.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}</td>
                <td className="py-[0.4rem] font-mono text-[0.68rem] text-ink-2">{r.keyPath}</td>
                <td className="px-[0.6rem] py-[0.4rem] text-right">
                  {removing === r.id ? (
                    <div className="flex items-center justify-end gap-[0.3rem]">
                      <span className="text-[0.7rem] text-ink-2">{t('Delete request and key?')}</span>
                      <button
                        type="button"
                        aria-label={t('Confirm delete')}
                        className={DANGER_BTN}
                        onClick={() => {
                          setRemoving(null);
                          remove.mutate({ id: r.id }, { onSuccess: () => fb.setNotice(t('Signing request and its key deleted')), onError: (e: Error) => fb.setError(e.message || t('Could not delete the request')) });
                        }}
                      >
                        <Check className="h-[0.8rem] w-[0.8rem]" />
                      </button>
                      <button type="button" aria-label={t('Cancel delete')} className={ICON_BTN} onClick={() => setRemoving(null)}>
                        <X className="h-[0.8rem] w-[0.8rem]" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-end gap-[0.3rem]">
                      <button type="button" aria-label={t('View request for {commonName}', { commonName: r.commonName })} className={ICON_BTN} onClick={() => setViewing(r.id)}>
                        <Eye className="h-[0.8rem] w-[0.8rem]" />
                      </button>
                      <button type="button" aria-label={t('Delete request for {commonName}', { commonName: r.commonName })} className={DANGER_BTN} onClick={() => setRemoving(r.id)}>
                        <Trash2 className="h-[0.8rem] w-[0.8rem]" />
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
