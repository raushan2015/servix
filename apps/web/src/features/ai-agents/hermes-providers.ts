// Author: RAUSHAN KUMAR CHAUDHARY
import type { HermesProviderId } from '@servix/types';
import { t } from '@/lib/i18n';

export interface HermesProviderOption {
  id: HermesProviderId;
  get label(): string;
  needsKey: boolean;
  needsBaseUrl: boolean;
  defaultBaseUrl?: string;
  defaultModel: string;
}

export const HERMES_PROVIDER_OPTIONS: HermesProviderOption[] = [
  { id: 'openrouter', get label() { return 'OpenRouter'; }, needsKey: true, needsBaseUrl: false, defaultModel: 'anthropic/claude-sonnet-4.6' },
  { id: 'anthropic', get label() { return 'Anthropic'; }, needsKey: true, needsBaseUrl: false, defaultModel: 'claude-sonnet-4-6' },
  { id: 'openai-api', get label() { return 'OpenAI API'; }, needsKey: true, needsBaseUrl: false, defaultModel: 'gpt-5' },
  { id: 'gemini', get label() { return 'Google Gemini'; }, needsKey: true, needsBaseUrl: false, defaultModel: 'gemini-2.5-pro' },
  { id: 'deepseek', get label() { return 'DeepSeek'; }, needsKey: true, needsBaseUrl: false, defaultModel: 'deepseek-chat' },
  { id: 'nvidia', get label() { return 'NVIDIA NIM'; }, needsKey: true, needsBaseUrl: false, defaultModel: 'openai/gpt-oss-120b' },
  { id: 'xai', get label() { return 'xAI (Grok)'; }, needsKey: true, needsBaseUrl: false, defaultModel: 'grok-4' },
  { id: 'zai', get label() { return 'Z.AI (GLM)'; }, needsKey: true, needsBaseUrl: false, defaultModel: 'glm-4.7' },
  { id: 'kimi-coding', get label() { return 'Kimi / Moonshot'; }, needsKey: true, needsBaseUrl: false, defaultModel: 'kimi-for-coding' },
  { id: 'minimax', get label() { return 'MiniMax'; }, needsKey: true, needsBaseUrl: false, defaultModel: 'MiniMax-M2.5' },
  { id: 'huggingface', get label() { return 'Hugging Face'; }, needsKey: true, needsBaseUrl: false, defaultModel: 'Qwen/Qwen3-Coder-480B-A35B-Instruct' },
  { id: 'ai-gateway', get label() { return 'Vercel AI Gateway'; }, needsKey: true, needsBaseUrl: false, defaultModel: 'anthropic/claude-sonnet-4.6' },
  { id: 'lmstudio', get label() { return t('LM Studio (local)'); }, needsKey: false, needsBaseUrl: false, defaultBaseUrl: 'http://127.0.0.1:1234/v1', defaultModel: 'local-model' },
  { id: 'custom', get label() { return t('Ollama / vLLM / Custom OpenAI URL'); }, needsKey: false, needsBaseUrl: true, defaultBaseUrl: 'http://127.0.0.1:11434/v1', defaultModel: 'llama3.3' },
];
