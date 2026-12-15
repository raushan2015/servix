// Author: RAUSHAN KUMAR CHAUDHARY
import type { HermesProviderId } from '@servix/types';
import { t } from '@/lib/i18n';

export interface HermesProviderOption {
  id: HermesProviderId;
  readonly label: string;
  needsKey: boolean;
  needsBaseUrl: boolean;
  defaultBaseUrl?: string;
  defaultModel: string;
}

export const HERMES_PROVIDER_OPTIONS: HermesProviderOption[] = [
  { id: 'openrouter', label: 'OpenRouter', needsKey: true, needsBaseUrl: false, defaultModel: 'anthropic/claude-sonnet-4.6' },
  { id: 'anthropic', label: 'Anthropic', needsKey: true, needsBaseUrl: false, defaultModel: 'claude-sonnet-4-6' },
  { id: 'openai-api', label: 'OpenAI API', needsKey: true, needsBaseUrl: false, defaultModel: 'gpt-5' },
  { id: 'gemini', label: 'Google Gemini', needsKey: true, needsBaseUrl: false, defaultModel: 'gemini-2.5-pro' },
  { id: 'deepseek', label: 'DeepSeek', needsKey: true, needsBaseUrl: false, defaultModel: 'deepseek-chat' },
  { id: 'nvidia', label: 'NVIDIA NIM', needsKey: true, needsBaseUrl: false, defaultModel: 'openai/gpt-oss-120b' },
  { id: 'xai', label: 'xAI (Grok)', needsKey: true, needsBaseUrl: false, defaultModel: 'grok-4' },
  { id: 'zai', label: 'Z.AI (GLM)', needsKey: true, needsBaseUrl: false, defaultModel: 'glm-4.7' },
  { id: 'kimi-coding', label: 'Kimi / Moonshot', needsKey: true, needsBaseUrl: false, defaultModel: 'kimi-for-coding' },
  { id: 'minimax', label: 'MiniMax', needsKey: true, needsBaseUrl: false, defaultModel: 'MiniMax-M2.5' },
  { id: 'huggingface', label: 'Hugging Face', needsKey: true, needsBaseUrl: false, defaultModel: 'Qwen/Qwen3-Coder-480B-A35B-Instruct' },
  { id: 'ai-gateway', label: 'Vercel AI Gateway', needsKey: true, needsBaseUrl: false, defaultModel: 'anthropic/claude-sonnet-4.6' },
  { id: 'lmstudio', get label() { return t('LM Studio (local)'); }, needsKey: false, needsBaseUrl: false, defaultBaseUrl: 'http://127.0.0.1:1234/v1', defaultModel: 'local-model' },
  { id: 'custom', get label() { return t('Ollama / vLLM / Custom OpenAI URL'); }, needsKey: false, needsBaseUrl: true, defaultBaseUrl: 'http://127.0.0.1:11434/v1', defaultModel: 'llama3.3' },
];
