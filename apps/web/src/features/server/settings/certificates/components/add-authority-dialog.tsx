// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '../../components/btn';
import { useFeedback } from '../../use-feedback';
import { useAddCertificateAuthority } from '../api/actions/use-add-certificate-authority';
import { AREA, INPUT, LABEL } from './field-styles';
import { t } from '@/lib/i18n';

/** Paste a CA certificate to add it to the host's trust store. */
export function AddAuthorityDialog({ anchors, onClose }: { anchors: string; onClose: () => void }) {
  const fb = useFeedback();
  const add = useAddCertificateAuthority();
  const [name, setName] = useState('');
  const [pem, setPem] = useState('');

  return (
    <Dialog
      title={t('Add Certificate Authority')}
      subtitle={t('Every program on this server will trust certificates signed by it. Stored in {anchors}.', { anchors })}
      width="44rem"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-[0.5rem]">
          <Btn onClick={onClose}>{t('Cancel')}</Btn>
          <Btn
            variant="primary"
            disabled={!pem.includes('BEGIN CERTIFICATE') || add.isPending}
            onClick={() =>
              add.mutate(
                { name: name.trim() || undefined, pem },
                {
                  onSuccess: () => {
                    fb.setNotice(t('Certificate authority added to the trust store'));
                    onClose();
                  },
                  onError: (e: Error) => fb.setError(e.message || t('Could not add the authority')),
                },
              )
            }
          >
            {add.isPending ? t('Adding…') : t('Trust this Authority')}
          </Btn>
        </div>
      }
    >
      <div className="flex flex-col gap-[0.8rem]">
        <label className={LABEL}>
          {t('Name (optional — taken from the certificate otherwise)')}
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('company-root-ca')} className={INPUT} />
        </label>
        <label className={LABEL}>
          {t('CA certificate (PEM, one certificate)')}
          <textarea value={pem} onChange={(e) => setPem(e.target.value)} placeholder={t('-----BEGIN CERTIFICATE-----…')} rows={10} className={AREA} />
        </label>
      </div>
    </Dialog>
  );
}
