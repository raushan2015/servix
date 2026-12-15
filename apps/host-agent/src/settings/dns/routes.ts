// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { dnsOverview, dnsTest } from './overview.js';
import { setDns } from './write-dns.js';
import { addHostEntry, deleteHostEntry, updateHostEntry } from './write-hosts.js';
import { clearDnsCache, updateResolverSettings } from './write-resolver.js';

export function dnsRoutes(): Routes {
  return {
    'GET /v1/dns': () => dnsOverview(),
    'POST /v1/dns/config': ({ body }) => setDns(body),
    'POST /v1/dns/resolver': ({ body }) => updateResolverSettings(body),
    'POST /v1/dns/hosts/add': ({ body }) => addHostEntry(body),
    'POST /v1/dns/hosts/update': ({ body }) => updateHostEntry(body),
    'POST /v1/dns/hosts/delete': ({ body }) => deleteHostEntry(body),
    'POST /v1/dns/test': ({ body }) => dnsTest(body),
    'POST /v1/dns/cache/clear': () => clearDnsCache(),
  };
}
