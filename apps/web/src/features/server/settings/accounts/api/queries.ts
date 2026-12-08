'use client';

import type { AccountsOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export const useAccounts = () => useQuery({ queryKey: qk.accounts, queryFn: () => api<AccountsOverview>('/server/accounts'), refetchInterval: 30_000 });
