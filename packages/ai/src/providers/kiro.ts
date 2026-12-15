// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

export default defineProvider({
  key: 'kiro',
  name: 'AWS Kiro',
  kind: 'commercial',
  description: 'AWS Kiro CLI coding agent supporting free AWS Builder ID and Kiro subscriptions.',
  subtitle: 'Builder ID & Kiro Pro',
  capabilities: ['Subscription', 'Code', 'Agents'],
  modelCount: 10,
  models: [],
  modelTypes: ['chat', 'code'],
  regions: ['global', 'us', 'eu'],
  website: 'https://kiro.dev',
  docs: 'https://kiro.dev/docs/cli/',
  popularity: 26,
  verified: '2026-12-03',
  subscription: {
    cli: 'kiro-cli',
    plans: ['Builder ID (free)', 'Kiro Pro', 'Kiro Pro+', 'Kiro Power'],
    billing: 'Uses your Kiro plan or free AWS Builder ID credits.',
    policy: {
      status: 'allowed-with-conditions',
      summary: 'Runs the official AWS Kiro CLI with your own Builder ID or Kiro subscription.',
      source: 'https://kiro.dev/terms/',
    },
  },
});
