import type { PresetId } from "@notulagentic/shared";

export interface ProviderPreset {
  id: PresetId;
  label: string;
  category: "local" | "free_tier" | "paid" | "custom";
  baseUrl: string;
  defaultModel: string;
  defaultContextWindow: number;
  supportsJsonMode: boolean;
  supportsTranscription: boolean;
  docsUrl: string;
  note?: string;
}

export const FREE_TIER_DISCLAIMER =
  "Kuota dan ketentuan gratis ditentukan provider dan dapat berubah.";

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: "ollama",
    label: "Ollama",
    category: "local",
    baseUrl: "http://127.0.0.1:11434/v1",
    defaultModel: "qwen2.5:7b",
    defaultContextWindow: 32768,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://ollama.com/download"
  },
  {
    id: "lmstudio",
    label: "LM Studio",
    category: "local",
    baseUrl: "http://127.0.0.1:1234/v1",
    defaultModel: "local-model",
    defaultContextWindow: 32768,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://lmstudio.ai/"
  },
  {
    id: "groq",
    label: "Groq",
    category: "free_tier",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
    defaultContextWindow: 32768,
    supportsJsonMode: true,
    supportsTranscription: true,
    docsUrl: "https://console.groq.com/keys",
    note: FREE_TIER_DISCLAIMER
  },
  {
    id: "gemini",
    label: "Google Gemini",
    category: "free_tier",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-2.5-flash",
    defaultContextWindow: 131072,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://aistudio.google.com/apikey",
    note: FREE_TIER_DISCLAIMER
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    category: "free_tier",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "meta-llama/llama-3.3-70b-instruct:free",
    defaultContextWindow: 32768,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://openrouter.ai/keys",
    note: FREE_TIER_DISCLAIMER
  },
  {
    id: "openai",
    label: "OpenAI",
    category: "paid",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4.1-mini",
    defaultContextWindow: 128000,
    supportsJsonMode: true,
    supportsTranscription: true,
    docsUrl: "https://platform.openai.com/api-keys"
  },
  {
    id: "anthropic",
    label: "Anthropic",
    category: "paid",
    baseUrl: "https://api.anthropic.com/v1",
    defaultModel: "claude-sonnet-4-20250514",
    defaultContextWindow: 200000,
    supportsJsonMode: false,
    supportsTranscription: false,
    docsUrl: "https://console.anthropic.com/settings/keys"
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    category: "paid",
    baseUrl: "https://api.deepseek.com",
    defaultModel: "deepseek-chat",
    defaultContextWindow: 65536,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://platform.deepseek.com/api_keys"
  },
  {
    id: "mistral",
    label: "Mistral",
    category: "paid",
    baseUrl: "https://api.mistral.ai/v1",
    defaultModel: "mistral-small-latest",
    defaultContextWindow: 32768,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://console.mistral.ai/api-keys"
  },
  {
    id: "custom",
    label: "Kustom (OpenAI-compatible)",
    category: "custom",
    baseUrl: "http://127.0.0.1:8080/v1",
    defaultModel: "default",
    defaultContextWindow: 8000,
    supportsJsonMode: false,
    supportsTranscription: false,
    docsUrl: ""
  }
];
