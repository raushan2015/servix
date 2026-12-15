// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SkillDetail, SkillLibrary, SkillSourceUpdate } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export const useSkillLibrary = () => {
  const { key, api } = useServerApi();
  return useQuery({
    queryKey: key(qk.skills),
    queryFn: () => api<SkillLibrary>('/skills'),
    staleTime: 60_000,
  });
};

export const useSkill = (skillKey: string | null) => {
  const { key, api } = useServerApi();
  return useQuery({
    queryKey: key(qk.skill(skillKey ?? '')),
    queryFn: () => api<SkillDetail>(`/skills/${skillKey}`),
    enabled: !!skillKey,
    staleTime: 60_000,
  });
};

/** Whether newer skills are published where the library comes from (asked by who manages the server). */
export const useSkillUpdates = (enabled: boolean) => {
  const { key, api } = useServerApi();
  return useQuery({
    queryKey: key(qk.skillUpdates),
    queryFn: () => api<SkillSourceUpdate[]>('/skills/updates'),
    enabled,
    staleTime: 10 * 60_000,
    retry: false,
  });
};
