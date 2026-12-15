// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { Shield } from 'lucide-react';
import { useServerApi } from '@/lib/use-server-api';
import { SettingsHeader } from '../components/settings-header';
import { SettingsShell } from '../components/settings-shell';
import { useCertificatesOverview } from './api/queries';
import { AcmeSettings } from './components/acme-settings';
import { AcmeTab } from './components/acme-tab';
import { AuthoritiesTab } from './components/authorities-tab';
import { CsrTab } from './components/csr-tab';
import { ImportExportTab } from './components/import-export-tab';
import { AddCertificateButton } from './components/add-certificate-button';
import { CertificateChain } from './components/certificate-chain';
import { CertificateDetails } from './components/certificate-details';
import { CertificateList } from './components/certificate-list';
import { CertificateMonitoring } from './components/certificate-monitoring';
import { CertificatesNavTabs, type CertificateTab } from './components/certificates-nav-tabs';
import { CertificatesSummary } from './components/certificates-summary';
import { t } from '@/lib/i18n';

export function CertificatesView() {
  const { activeId: serverKey, can } = useServerApi();
  const { data, dataUpdatedAt, isFetching, refetch } = useCertificatesOverview();
  const [tab, setTab] = useState<CertificateTab>('certificates');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const canManageCerts = can('security:manage');

  const certs = data?.certificates ?? [];
  // Ensure we have a selected certificate if data is loaded and none is selected
  const activeId = selectedId || certs[0]?.id || null;
  const selectedCert = certs.find((c) => c.id === activeId);

  return (
    <SettingsShell
      header={
        <SettingsHeader
          icon={Shield}
          crumb={t('Certificates')}
          title={t('Certificates')}
          subtitle={t('Manage SSL/TLS certificates for your server, services, and domains. Install, renew, and monitor certificates to keep your connections secure.')}
          updatedAt={dataUpdatedAt || undefined}
          refreshing={isFetching}
          onRefresh={() => void refetch()}
        />
      }
    >
      <div key={serverKey} className="contents">
      <CertificatesSummary data={data} />

      <div className="mt-[0.9rem] flex items-center justify-between">
        <CertificatesNavTabs active={tab} onTab={setTab} />
        {canManageCerts && <AddCertificateButton />}
      </div>

      <div className="mt-[0.8rem] flex min-h-0 flex-1 flex-col gap-[0.8rem]">
        {tab === 'ca' && <AuthoritiesTab />}
        {tab === 'acme' && <AcmeTab certificates={certs} acme={data?.acme} selected={activeId} onSelect={setSelectedId} />}
        {tab === 'csr' && <CsrTab />}
        {tab === 'import-export' && <ImportExportTab certificates={certs} />}
        {tab === 'certificates' && (
          <>
            <div className="flex h-[18rem] min-h-0 shrink-0 flex-col">
              <CertificateList certificates={certs} selected={activeId} onSelect={setSelectedId} />
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[23.5rem_minmax(0,1fr)_22rem] gap-[0.8rem]">
              <CertificateDetails cert={selectedCert} />
              <CertificateChain cert={selectedCert} />
              <div className="grid min-h-0 lg:grid-rows-[minmax(0,1.2fr)_minmax(0,1fr)] gap-[0.8rem]">
                <AcmeSettings acme={data?.acme} />
                <CertificateMonitoring summary={data?.summary} certificates={certs} acme={data?.acme} />
              </div>
            </div>
          </>
        )}
      </div>
      </div>
    </SettingsShell>
  );
}
