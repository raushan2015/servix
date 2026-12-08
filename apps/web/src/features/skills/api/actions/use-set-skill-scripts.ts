'use client';

import type { SkillSettings } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateSkills } from '../invalidate';

/** Install skills with or without their scripts. */
export function useSetSkillScripts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (allow: boolean) => api<SkillSettings>('/skills/scripts', { method: 'PUT', body: JSON.stringify({ allow }) }),
    onSuccess: () => invalidateSkills(qc),
  });
}
