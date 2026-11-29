import type { PresetId } from "@notulagentic/shared";

export interface ProviderGuide {
  needsKey: boolean;
  steps: { id: string[]; en: string[] };
}

function keyGuide(site: string, extraId?: string, extraEn?: string): ProviderGuide {
  return {
    needsKey: true,
    steps: {
      id: [
        `Buka ${site} lewat tombol "Ambil API key" di bawah, lalu daftar atau masuk.`,
        "Buat API key baru, lalu salin.",
        ...(extraId ? [extraId] : []),
        'Tempel API key di kolom API Key, tekan "Ambil daftar model", pilih model, lalu Simpan.'
      ],
      en: [
        `Open ${site} with the "Get API key" button below, then sign up or sign in.`,
        "Create a new API key and copy it.",
        ...(extraEn ? [extraEn] : []),
        'Paste it into the API Key field, press "Fetch models", pick a model, then Save.'
      ]
    }
  };
}

export const PROVIDER_GUIDES: Record<PresetId, ProviderGuide> = {
  ollama: {
    needsKey: false,
    steps: {
      id: [
        "Unduh dan pasang Ollama dari ollama.com/download.",
        "Buka Terminal / PowerShell, jalankan: ollama pull qwen2.5:7b (sekitar 4,7 GB, sekali saja).",
        'Biarkan Ollama berjalan, lalu tekan "Ambil daftar model" di sini. Tidak perlu API key.',
        "Data tidak keluar dari laptop. Butuh RAM minimal 8 GB untuk model 7B."
      ],
      en: [
        "Download and install Ollama from ollama.com/download.",
        "Open Terminal / PowerShell and run: ollama pull qwen2.5:7b (about 4.7 GB, once).",
        'Keep Ollama running, then press "Fetch models" here. No API key needed.',
        "Data never leaves your laptop. A 7B model needs at least 8 GB of RAM."
      ]
    }
  },
  lmstudio: {
    needsKey: false,
    steps: {
      id: [
        "Pasang LM Studio dari lmstudio.ai, lalu unduh satu model dari tab Discover.",
        "Buka tab Developer, muat model, lalu tekan Start Server (port 1234).",
        'Tekan "Ambil daftar model" di sini. Tidak perlu API key.'
      ],
      en: [
        "Install LM Studio from lmstudio.ai and download a model from the Discover tab.",
        "Open the Developer tab, load the model, and press Start Server (port 1234).",
        'Press "Fetch models" here. No API key needed.'
      ]
    }
  },
  "9router": {
    needsKey: true,
    steps: {
      id: [
        "Pasang Node.js, lalu jalankan 9Router di Terminal: npx 9router (dashboard terbuka di http://localhost:20128).",
        "Di dashboard 9Router, sambungkan akun provider yang Anda punya (Claude, Codex, Gemini, dan lainnya).",
        "Salin API key dari dashboard 9Router dan tempel di kolom API Key.",
        "Jika 9Router berjalan di komputer/VPS lain, ganti Base URL menjadi http://ALAMAT-IP:20128/v1.",
        'Tekan "Ambil daftar model": semua model dari akun yang tersambung akan muncul.'
      ],
      en: [
        "Install Node.js, then run 9Router in a terminal: npx 9router (the dashboard opens at http://localhost:20128).",
        "In the 9Router dashboard, connect the provider accounts you have (Claude, Codex, Gemini, and others).",
        "Copy the API key from the 9Router dashboard and paste it into the API Key field.",
        "If 9Router runs on another computer or VPS, change the Base URL to http://IP-ADDRESS:20128/v1.",
        'Press "Fetch models": every model from the connected accounts appears.'
      ]
    }
  },
  groq: keyGuide(
    "console.groq.com",
    "Groq punya kuota gratis harian.",
    "Groq has a free daily quota."
  ),
  gemini: keyGuide(
    "Google AI Studio",
    "Gemini Flash punya kuota gratis; cukup akun Google.",
    "Gemini Flash has a free quota; a Google account is enough."
  ),
  openrouter: keyGuide(
    "openrouter.ai",
    'Model berakhiran ":free" bisa dipakai tanpa saldo, dengan batas harian.',
    'Models ending in ":free" work without credit, with a daily limit.'
  ),
  openai: keyGuide(
    "platform.openai.com",
    "Isi saldo di menu Billing terlebih dahulu.",
    "Add credit under Billing first."
  ),
  anthropic: keyGuide(
    "console.anthropic.com",
    "Isi saldo di menu Billing terlebih dahulu.",
    "Add credit under Billing first."
  ),
  deepseek: keyGuide(
    "platform.deepseek.com",
    "Isi saldo terlebih dahulu.",
    "Top up your balance first."
  ),
  mistral: keyGuide("console.mistral.ai"),
  xai: keyGuide("console.x.ai"),
  together: keyGuide("api.together.ai"),
  fireworks: keyGuide("fireworks.ai"),
  cerebras: keyGuide(
    "cloud.cerebras.ai",
    "Cerebras punya kuota gratis.",
    "Cerebras has a free quota."
  ),
  sambanova: keyGuide(
    "cloud.sambanova.ai",
    "SambaNova punya kuota gratis.",
    "SambaNova has a free quota."
  ),
  nvidia: keyGuide(
    "build.nvidia.com",
    "Akun baru mendapat kredit gratis.",
    "New accounts get free credits."
  ),
  huggingface: keyGuide(
    "huggingface.co",
    'Buat token jenis "Fine-grained" dengan izin "Make calls to Inference Providers".',
    'Create a fine-grained token with "Make calls to Inference Providers" permission.'
  ),
  github: keyGuide(
    "GitHub",
    "Buat fine-grained personal access token dengan izin Models: read. Gratis dengan batas harian.",
    "Create a fine-grained personal access token with Models: read permission. Free with a daily limit."
  ),
  perplexity: keyGuide("perplexity.ai"),
  moonshot: keyGuide("platform.moonshot.ai"),
  dashscope: keyGuide("Alibaba Cloud Model Studio"),
  zhipu: keyGuide("open.bigmodel.cn"),
  cohere: keyGuide(
    "dashboard.cohere.com",
    "Trial key gratis tersedia.",
    "A free trial key is available."
  ),
  custom: {
    needsKey: false,
    steps: {
      id: [
        "Isi Base URL server yang kompatibel dengan OpenAI (biasanya berakhiran /v1).",
        "Isi API key jika server memintanya.",
        'Tekan "Ambil daftar model", pilih model, lalu Simpan.'
      ],
      en: [
        "Enter the base URL of an OpenAI-compatible server (usually ending in /v1).",
        "Enter an API key if the server requires one.",
        'Press "Fetch models", pick a model, then Save.'
      ]
    }
  }
};
