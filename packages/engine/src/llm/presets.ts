import type { CliAgent, PresetId } from "@notulagentic/shared";

export interface ProviderPreset {
  id: PresetId;
  label: string;
  category: "local" | "router" | "free_tier" | "paid" | "custom";
  baseUrl: string;
  defaultModel: string;
  defaultContextWindow: number;
  supportsJsonMode: boolean;
  supportsTranscription: boolean;
  docsUrl: string;
  note?: string;
  cliAgent?: CliAgent;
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
    id: "9router",
    label: "9Router",
    category: "router",
    baseUrl: "http://localhost:20128/v1",
    defaultModel: "auto",
    defaultContextWindow: 128000,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://docs.9router.com/",
    note: "Jalankan 9Router (npx 9router), sambungkan akun provider di dashboard-nya, lalu salin API key dari dashboard."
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
    label: "Google (Gemini / Antigravity)",
    category: "free_tier",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-2.5-flash",
    defaultContextWindow: 131072,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://aistudio.google.com/apikey",
    note: FREE_TIER_DISCLAIMER,
    cliAgent: "antigravity"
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
    label: "OpenAI (ChatGPT / Codex)",
    category: "paid",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4.1-mini",
    defaultContextWindow: 128000,
    supportsJsonMode: true,
    supportsTranscription: true,
    docsUrl: "https://platform.openai.com/api-keys",
    cliAgent: "codex"
  },
  {
    id: "anthropic",
    label: "Anthropic (Claude / Claude Code)",
    category: "paid",
    baseUrl: "https://api.anthropic.com/v1",
    defaultModel: "claude-sonnet-4-20250514",
    defaultContextWindow: 200000,
    supportsJsonMode: false,
    supportsTranscription: false,
    docsUrl: "https://console.anthropic.com/settings/keys",
    cliAgent: "claude"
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
    label: "Mistral (Le Chat)",
    category: "paid",
    baseUrl: "https://api.mistral.ai/v1",
    defaultModel: "mistral-small-latest",
    defaultContextWindow: 32768,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://console.mistral.ai/api-keys"
  },
  {
    id: "xai",
    label: "xAI Grok",
    category: "paid",
    baseUrl: "https://api.x.ai/v1",
    defaultModel: "grok-3-mini",
    defaultContextWindow: 131072,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://console.x.ai/"
  },
  {
    id: "together",
    label: "Together AI",
    category: "paid",
    baseUrl: "https://api.together.xyz/v1",
    defaultModel: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
    defaultContextWindow: 131072,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://api.together.ai/settings/api-keys"
  },
  {
    id: "fireworks",
    label: "Fireworks AI",
    category: "paid",
    baseUrl: "https://api.fireworks.ai/inference/v1",
    defaultModel: "accounts/fireworks/models/llama-v3p3-70b-instruct",
    defaultContextWindow: 131072,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://fireworks.ai/account/api-keys"
  },
  {
    id: "cerebras",
    label: "Cerebras",
    category: "free_tier",
    baseUrl: "https://api.cerebras.ai/v1",
    defaultModel: "llama-3.3-70b",
    defaultContextWindow: 65536,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://cloud.cerebras.ai/",
    note: FREE_TIER_DISCLAIMER
  },
  {
    id: "sambanova",
    label: "SambaNova",
    category: "free_tier",
    baseUrl: "https://api.sambanova.ai/v1",
    defaultModel: "Meta-Llama-3.3-70B-Instruct",
    defaultContextWindow: 131072,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://cloud.sambanova.ai/apis",
    note: FREE_TIER_DISCLAIMER
  },
  {
    id: "nvidia",
    label: "NVIDIA NIM",
    category: "free_tier",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    defaultModel: "meta/llama-3.3-70b-instruct",
    defaultContextWindow: 131072,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://build.nvidia.com/",
    note: FREE_TIER_DISCLAIMER
  },
  {
    id: "huggingface",
    label: "Hugging Face",
    category: "free_tier",
    baseUrl: "https://router.huggingface.co/v1",
    defaultModel: "meta-llama/Llama-3.3-70B-Instruct",
    defaultContextWindow: 131072,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://huggingface.co/settings/tokens",
    note: FREE_TIER_DISCLAIMER
  },
  {
    id: "github",
    label: "GitHub Models",
    category: "free_tier",
    baseUrl: "https://models.github.ai/inference",
    defaultModel: "openai/gpt-4.1-mini",
    defaultContextWindow: 128000,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://github.com/settings/personal-access-tokens",
    note: FREE_TIER_DISCLAIMER
  },
  {
    id: "perplexity",
    label: "Perplexity",
    category: "paid",
    baseUrl: "https://api.perplexity.ai",
    defaultModel: "sonar",
    defaultContextWindow: 127072,
    supportsJsonMode: false,
    supportsTranscription: false,
    docsUrl: "https://www.perplexity.ai/settings/api"
  },
  {
    id: "moonshot",
    label: "Moonshot Kimi",
    category: "paid",
    baseUrl: "https://api.moonshot.ai/v1",
    defaultModel: "moonshot-v1-32k",
    defaultContextWindow: 32768,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://platform.moonshot.ai/console/api-keys"
  },
  {
    id: "dashscope",
    label: "Alibaba Qwen (DashScope)",
    category: "paid",
    baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    defaultModel: "qwen-plus",
    defaultContextWindow: 131072,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://www.alibabacloud.com/help/en/model-studio/get-api-key"
  },
  {
    id: "zhipu",
    label: "Zhipu GLM",
    category: "paid",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    defaultModel: "glm-4-flash",
    defaultContextWindow: 128000,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://open.bigmodel.cn/usercenter/apikeys"
  },
  {
    id: "cohere",
    label: "Cohere",
    category: "paid",
    baseUrl: "https://api.cohere.ai/compatibility/v1",
    defaultModel: "command-a-03-2025",
    defaultContextWindow: 256000,
    supportsJsonMode: true,
    supportsTranscription: false,
    docsUrl: "https://dashboard.cohere.com/api-keys"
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
