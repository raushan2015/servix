// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

export default defineProvider({
  key: 'cursor',
  name: 'Cursor',
  kind: 'commercial',
  description: 'Cursor CLI coding agent running on your server using your own Cursor subscription.',
  subtitle: 'Cursor Pro, Ultra, Teams',
  capabilities: ['Subscription', 'Code', 'Agents'],
  modelCount: 20,
  models: [],
  modelTypes: ['chat', 'code'],
  regions: ['global'],
  website: 'https://cursor.com',
  docs: 'https://docs.cursor.com/en/cli/overview',
  popularity: 23,
  verified: '2026-12-03',
  subscription: {
    cli: 'cursor-cli',
    plans: ['Pro', 'Pro+', 'Ultra', 'Teams'],
    billing: 'Draws from your Cursor plan’s included agent usage.',
    policy: {
      status: 'allowed-with-conditions',
      summary: 'Runs the official Cursor CLI with your own Cursor sign-in.',
      source: 'https://cursor.com/terms-of-service',
    },
  },
});
