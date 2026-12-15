// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

export default defineProvider({
  key: 'crush',
  name: 'Charm Crush',
  kind: 'open_source',
  description: 'Glamorous terminal coding agent by Charmbracelet supporting multi-provider models and MCP.',
  subtitle: 'Charm · multi-provider agent',
  capabilities: ['Subscription', 'Code', 'Agents'],
  modelCount: 50,
  models: [],
  modelTypes: ['chat', 'code'],
  regions: ['global'],
  website: 'https://github.com/charmbracelet/crush',
  docs: 'https://github.com/charmbracelet/crush',
  popularity: 33,
  verified: '2026-12-03',
  subscription: {
    cli: 'crush',
    plans: ['Any provider Crush connects to'],
    billing: 'Counted by the provider or API key you connect inside Crush.',
    policy: {
      status: 'allowed',
      summary: 'Open-source Charm Crush CLI running with your own provider connection.',
      source: 'https://github.com/charmbracelet/crush',
    },
  },
});
