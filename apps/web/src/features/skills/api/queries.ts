'use client';

import type { SkillDetail, SkillLibrary, SkillSourceUpdate } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export const useSkillLibrary = () => useQuery({ queryKey: qk.skills, queryFn: () => api<SkillLibrary>('/skills'), staleTime: 60_000 });

export const useSkill = (key: string | null) =>
  useQuery({ queryKey: qk.skill(key ?? ''), queryFn: () => api<SkillDetail>(`/skills/${key}`), enabled: !!key, staleTime: 60_000 });

/** Whether newer skills are published where the library comes from (asked by who manages the server). */
export const useSkillUpdates = (enabled: boolean) =>
  useQuery({ queryKey: qk.skillUpdates, queryFn: () => api<SkillSourceUpdate[]>('/skills/updates'), enabled, staleTime: 10 * 60_000, retry: false });
