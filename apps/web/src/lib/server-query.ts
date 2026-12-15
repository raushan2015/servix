// Author: RAUSHAN KUMAR CHAUDHARY
import 'server-only';
import { dehydrate, QueryClient, type DehydratedState } from '@tanstack/react-query';
import { serverApi } from './server-api';

/**
 * Prefetch client queries on the server so a page's first paint is complete
 * (no empty-then-pop-in on refresh). Keys must match the client hooks exactly.
 */
export class ServerQueries {
  private readonly qc = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });

  /** Fetch now and return the data (for decisions like "which item is selected"). */
  async fetch<T>(key: readonly unknown[], path: string): Promise<T> {
    const data = await serverApi<T>(path);
    this.qc.setQueryData(key, data);
    return data;
  }

  /** Fetch in parallel; failures are left for the client to retry. */
  prefetch(entries: [readonly unknown[], string][]): Promise<void> {
    return Promise.all(entries.map(([queryKey, path]) => this.qc.prefetchQuery({ queryKey, queryFn: () => serverApi(path) }))).then(() => undefined);
  }

  state(): DehydratedState {
    return dehydrate(this.qc);
  }
}
