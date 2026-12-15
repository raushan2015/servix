// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { CompanyProfile } from '@servix/types';
import type { UpdateCompanyInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Company Profile › Save. Refreshes the shell (organization name in menus). */
export function useUpdateCompany() {
  const qc = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: (input: UpdateCompanyInput) => api<CompanyProfile>('/settings/company', { method: 'PATCH', body: JSON.stringify(input) }),
    onSuccess: (company) => {
      qc.setQueryData(qk.company, company);
      void qc.invalidateQueries({ queryKey: ['settings'] });
      void qc.invalidateQueries({ queryKey: qk.me });
      router.refresh();
    },
  });
}
