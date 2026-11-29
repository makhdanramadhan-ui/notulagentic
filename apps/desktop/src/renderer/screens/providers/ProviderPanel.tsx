import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Save,
  Trash2,
  X
} from "lucide-react";
import type {
  CliAgentStatus,
  PresetId,
  ProviderConnection,
  ProviderModel,
  ProviderProfile,
  ReasoningEffort
} from "@notulagentic/shared";
import { EffortSelect, loadModelCatalog, modelOptions } from "../../components/ModelPicker";
import { ComboInput, Select } from "../../components/ui/Select";
import { GlassPanel, NeuButton, NeuSegmented } from "../../components/ui/Primitives";
import { useText } from "../../i18n/useText";
import { errorText } from "../../lib/errorText";
import { useUiStore } from "../../store/uiStore";
import type { ProviderPresetInfo } from "../../vite-env";
import { CLI_AGENT_INFO, CliConnect } from "./CliConnect";
import { PROVIDER_GUIDES } from "./providerGuides";

const CATEGORY_ORDER: ProviderPresetInfo["category"][] = [
  "local",
  "router",
  "free_tier",
  "paid",
  "custom"
];

interface FormState {
  id: string | null;
  apiKeyRef?: string;
  preset: PresetId;
  connection: ProviderConnection;
  label: string;
  baseUrl: string;
  model: string;
  effort?: ReasoningEffort;
  apiKey: string;
}

function formFromPreset(preset: ProviderPresetInfo): FormState {
  return {
    id: null,
    preset: preset.id,
    connection: "api",
    label: preset.label,
    baseUrl: preset.baseUrl,
    model: preset.defaultModel,
    apiKey: ""
  };
}

export function ProviderPanel({
  presets,
  providers,
  onChanged
}: {
  presets: ProviderPresetInfo[];
  providers: ProviderProfile[];
  onChanged: () => Promise<void>;
}) {
  const tr = useText();
  const lang = useUiStore((s) => s.lang);
  const pushToast = useUiStore((s) => s.pushToast);
  const [form, setForm] = useState<FormState | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [models, setModels] = useState<ProviderModel[]>([]);
  const [fetching, setFetching] = useState(false);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [cliStatus, setCliStatus] = useState<CliAgentStatus | null>(null);
  const [local, setLocal] = useState<{
    ollama: { available: boolean; models: string[] };
    lmstudio: { available: boolean; models: string[] };
  } | null>(null);

  useEffect(() => {
    if (!form && presets.length > 0) setForm(formFromPreset(presets[0]!));
  }, [form, presets]);

  useEffect(() => {
    void window.notulagentic
      .detectLocalLlm()
      .then(setLocal)
      .catch(() => setLocal(null));
  }, []);

  const preset = presets.find((p) => p.id === form?.preset);
  const categoryLabel: Record<ProviderPresetInfo["category"], string> = {
    local: tr("Lokal (data tetap di laptop)", "Local (data stays on your laptop)"),
    router: tr("Router (banyak provider lewat satu key)", "Router (many providers, one key)"),
    free_tier: tr("Cloud dengan kuota gratis", "Cloud with a free tier"),
    paid: tr("Cloud berbayar", "Paid cloud"),
    custom: tr("Lainnya", "Other")
  };

  const update = useCallback((patch: Partial<FormState>) => {
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));
    setStatus(null);
  }, []);
  const setEffort = useCallback(
    (effort: ReasoningEffort | undefined) => update({ effort }),
    [update]
  );

  function choosePreset(id: PresetId) {
    const next = presets.find((p) => p.id === id);
    if (!next) return;
    setForm(formFromPreset(next));
    setModels([]);
    setStatus(null);
  }

  function chooseConnection(connection: ProviderConnection) {
    update({ connection, model: connection === "cli" ? "" : (preset?.defaultModel ?? "") });
    setModels([]);
    setCliStatus(null);
  }

  function startEdit(profile: ProviderProfile) {
    setForm({
      id: profile.id,
      apiKeyRef: profile.apiKeyRef,
      preset: profile.preset,
      connection: profile.connection ?? "api",
      label: profile.label,
      baseUrl: profile.baseUrl,
      model: profile.defaultModel,
      effort: profile.defaultEffort,
      apiKey: ""
    });
    setModels([]);
    setStatus(null);
  }

  if (!form) return null;
  const guide = PROVIDER_GUIDES[form.preset];
  const cliAgent = form.connection === "cli" ? preset?.cliAgent : undefined;

  async function fetchModels() {
    if (!form) return;
    setFetching(true);
    setStatus(null);
    try {
      const list = await window.notulagentic.listProviderModels(
        cliAgent
          ? { cliAgent }
          : {
              baseUrl: form.baseUrl.trim(),
              apiKey: form.apiKey.trim() || undefined,
              apiKeyRef: form.apiKey.trim() ? undefined : form.apiKeyRef,
              preset: form.preset
            }
      );
      setModels(list);
      if (list.length > 0 && !list.some((m) => m.id === form.model)) update({ model: list[0]!.id });
      setStatus({
        ok: list.length > 0,
        text:
          list.length > 0
            ? tr(
                `${list.length} model ditemukan. Pilih satu di kolom Model.`,
                `${list.length} models found. Pick one in the Model field.`
              )
            : tr(
                "Provider tidak mengembalikan model. Isi nama model manual.",
                "The provider returned no models. Type the model name manually."
              )
      });
    } catch (err) {
      setModels([]);
      setStatus({ ok: false, text: errorText(err) });
    } finally {
      setFetching(false);
    }
  }

  function buildProfile(id: string): ProviderProfile {
    const chosen = models.find((m) => m.id === form!.model);
    return {
      id,
      preset: form!.preset,
      connection: form!.connection,
      ...(cliAgent ? { cliAgent } : {}),
      label: form!.label.trim() || preset?.label || "Provider",
      baseUrl: form!.baseUrl.trim(),
      apiKeyRef: form!.apiKeyRef,
      defaultModel: form!.model.trim() || preset?.defaultModel || "default",
      defaultEffort: form!.effort,
      contextWindow: chosen?.contextWindow ?? preset?.defaultContextWindow ?? 8000,
      supportsJsonMode: preset?.supportsJsonMode ?? false,
      supportsTranscription: preset?.supportsTranscription ?? false
    };
  }

  async function testConnection() {
    setTesting(true);
    setStatus(null);
    try {
      const res = await window.notulagentic.testLlmConnection({
        profile: buildProfile("test-temp"),
        apiKey: form!.apiKey.trim() || undefined
      });
      setStatus({
        ok: true,
        text: tr(
          `Terhubung (${res.latencyMs} ms): ${res.reply}`,
          `Connected (${res.latencyMs} ms): ${res.reply}`
        )
      });
    } catch (err) {
      setStatus({ ok: false, text: errorText(err) });
    } finally {
      setTesting(false);
    }
  }

  async function save() {
    try {
      const profile = buildProfile(form!.id ?? `prov-${Date.now()}`);
      await window.notulagentic.saveProvider({ profile, apiKey: form!.apiKey.trim() || undefined });
      await loadModelCatalog(profile.id, true).catch(() => []);
      pushToast(
        "success",
        tr(`Provider ${profile.label} tersimpan.`, `Provider ${profile.label} saved.`)
      );
      setForm(formFromPreset(presets[0]!));
      setModels([]);
      setStatus(null);
      await onChanged();
    } catch (err) {
      pushToast("error", errorText(err));
    }
  }

  async function remove(profile: ProviderProfile) {
    await window.notulagentic.deleteProvider(profile.id, profile.apiKeyRef);
    pushToast(
      "success",
      tr(`Provider ${profile.label} dihapus.`, `Provider ${profile.label} removed.`)
    );
    if (form?.id === profile.id) setForm(formFromPreset(presets[0]!));
    await onChanged();
  }

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel className="p-4 flex flex-col gap-2.5 text-[13px]">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="w-2 h-2 rounded-full"
            style={{ background: providers.length > 0 ? "var(--accent-2)" : "var(--text-3)" }}
          />
          <strong>
            {providers.length > 0
              ? tr(
                  `${providers.length} provider tersambung`,
                  `${providers.length} provider${providers.length > 1 ? "s" : ""} connected`
                )
              : tr("Belum ada provider tersambung", "No provider connected yet")}
          </strong>
        </div>
        {providers.length > 0 ? (
          <ul className="list-none p-0 m-0 flex flex-wrap gap-2">
            {providers.map((p) => (
              <li
                key={p.id}
                className="px-3 py-1.5 rounded-full border flex items-center gap-1.5"
                style={{ background: "var(--bg)", borderColor: "var(--border)" }}
              >
                <span className="font-medium">{p.label}</span>
                <span className="font-mono-num text-[12px]" style={{ color: "var(--text-3)" }}>
                  {p.defaultModel}
                  {p.defaultEffort ? ` · ${p.defaultEffort}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0" style={{ color: "var(--text-3)" }}>
            {tr(
              "Pilih provider di bawah, ikuti langkahnya, lalu tekan Simpan provider.",
              "Pick a provider below, follow the steps, then press Save provider."
            )}
          </p>
        )}
        {local ? (
          <div
            className="flex flex-wrap gap-x-5 gap-y-1 text-[12px]"
            style={{ color: "var(--text-3)" }}
          >
            <span>
              Ollama:{" "}
              {local.ollama.available
                ? tr(
                    `aktif, ${local.ollama.models.length} model`,
                    `running, ${local.ollama.models.length} models`
                  )
                : tr("tidak terdeteksi", "not detected")}
            </span>
            <span>
              LM Studio:{" "}
              {local.lmstudio.available
                ? tr(
                    `aktif, ${local.lmstudio.models.length} model`,
                    `running, ${local.lmstudio.models.length} models`
                  )
                : tr("tidak terdeteksi", "not detected")}
            </span>
          </div>
        ) : null}
      </GlassPanel>

      <GlassPanel className="p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold m-0">
            {form.id
              ? tr(`Ubah ${form.label}`, `Edit ${form.label}`)
              : tr("Sambungkan provider baru", "Connect a new provider")}
          </h2>
          {form.id ? (
            <NeuButton onClick={() => setForm(formFromPreset(presets[0]!))}>
              <X className="w-4 h-4" /> {tr("Batal ubah", "Cancel edit")}
            </NeuButton>
          ) : null}
        </div>

        <label className="flex flex-col gap-1 text-[13px]">
          {tr("Provider", "Provider")}
          <Select<PresetId>
            value={form.preset}
            disabled={Boolean(form.id)}
            onChange={choosePreset}
            options={CATEGORY_ORDER.flatMap((cat) =>
              presets
                .filter((p) => p.category === cat)
                .map((p) => ({
                  value: p.id,
                  group: categoryLabel[cat],
                  label:
                    p.id === "custom"
                      ? tr("Kustom (OpenAI-compatible)", "Custom (OpenAI-compatible)")
                      : p.label
                }))
            )}
          />
        </label>

        {preset?.cliAgent ? (
          <div className="flex flex-col gap-1 text-[13px]">
            {tr("Cara masuk", "Sign-in method")}
            <NeuSegmented<ProviderConnection>
              ariaLabel={tr("Cara masuk", "Sign-in method")}
              value={form.connection}
              onChange={chooseConnection}
              options={[
                { value: "api", label: "API key" },
                {
                  value: "cli",
                  label: tr(
                    `Login akun (OAuth via ${CLI_AGENT_INFO[preset.cliAgent].name})`,
                    `Account sign-in (OAuth via ${CLI_AGENT_INFO[preset.cliAgent].name})`
                  )
                }
              ]}
            />
          </div>
        ) : null}

        {cliAgent ? (
          <>
            <CliConnect agent={cliAgent} onStatus={setCliStatus} />
            <label className="flex flex-col gap-1 text-[13px]">
              {tr("Nama profil", "Profile name")}
              <input
                value={form.label}
                onChange={(e) => update({ label: e.target.value })}
                className="neu-inset px-3 py-2 min-h-[40px]"
              />
            </label>
          </>
        ) : (
          <>
            <div
              className="p-4 rounded-[14px] text-[13px] flex flex-col gap-2"
              style={{ background: "var(--bg)" }}
            >
              <div className="font-semibold">{tr("Cara menyambungkan", "How to connect")}</div>
              <ol
                className="m-0 pl-5 list-decimal flex flex-col gap-1"
                style={{ color: "var(--text-2)" }}
              >
                {guide.steps[lang].map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              {preset?.docsUrl ? (
                <div>
                  <a
                    href={preset.docsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium"
                    style={{ color: "var(--accent-link)" }}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {guide.needsKey
                      ? tr("Ambil API key", "Get API key")
                      : tr("Buka situs resmi", "Open official site")}
                  </a>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-[13px]">
                {tr("Nama profil", "Profile name")}
                <input
                  value={form.label}
                  onChange={(e) => update({ label: e.target.value })}
                  className="neu-inset px-3 py-2 min-h-[40px]"
                />
              </label>
              <label className="flex flex-col gap-1 text-[13px]">
                Base URL
                <input
                  value={form.baseUrl}
                  onChange={(e) => update({ baseUrl: e.target.value })}
                  className="neu-inset px-3 py-2 min-h-[40px] font-mono-num"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1 text-[13px]">
              {guide.needsKey
                ? tr(
                    "API Key (disimpan terenkripsi di laptop ini, tidak pernah dikirim ke n8n)",
                    "API Key (stored encrypted on this laptop, never sent to n8n)"
                  )
                : tr("API Key (opsional)", "API Key (optional)")}
              <div className="flex gap-2">
                <input
                  type={showKey ? "text" : "password"}
                  value={form.apiKey}
                  onChange={(e) => update({ apiKey: e.target.value })}
                  placeholder={
                    form.id && form.apiKeyRef
                      ? tr(
                          "Kosongkan untuk memakai key tersimpan",
                          "Leave empty to keep the saved key"
                        )
                      : "sk-..."
                  }
                  className="neu-inset px-3 py-2 min-h-[40px] flex-1 font-mono-num"
                />
                <NeuButton
                  aria-label={
                    showKey
                      ? tr("Sembunyikan API key", "Hide API key")
                      : tr("Tampilkan API key", "Show API key")
                  }
                  onClick={() => setShowKey(!showKey)}
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </NeuButton>
              </div>
            </label>
          </>
        )}

        <div className="flex flex-wrap gap-2">
          <NeuButton
            disabled={fetching || (cliAgent ? !cliStatus?.loggedIn : !form.baseUrl.trim())}
            onClick={() => void fetchModels()}
          >
            <Download className={`w-4 h-4 ${fetching ? "animate-pulse" : ""}`} />
            {fetching ? tr("Mengambil…", "Fetching…") : tr("Ambil daftar model", "Fetch models")}
          </NeuButton>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3">
          <label className="flex flex-col gap-1 text-[13px]">
            {tr("Model bawaan", "Default model")}
            <ComboInput
              value={form.model}
              onChange={(model) => update({ model })}
              options={modelOptions(models)}
              placeholder={tr("Ketik atau pilih model", "Type or pick a model")}
              mono
            />
          </label>
          <label className="flex flex-col gap-1 text-[13px]">
            {tr("Effort bawaan", "Default effort")}
            <EffortSelect model={form.model} value={form.effort} onChange={setEffort} />
          </label>
        </div>
        <p className="m-0 text-[12px]" style={{ color: "var(--text-3)" }}>
          {tr(
            "Pilihan effort menyesuaikan model: Claude dan GPT punya low sampai max, DeepSeek punya low, high, dan max. Model tanpa reasoning tidak punya pilihan effort.",
            "Effort options follow the model: Claude and GPT offer low to max, DeepSeek offers low, high, and max. Models without reasoning have no effort setting."
          )}
        </p>

        {status ? (
          <div
            className="text-[13px] p-3 rounded-[12px] break-words"
            style={{
              background: status.ok ? "var(--bg)" : "var(--danger-bg)",
              color: status.ok ? "var(--text)" : "var(--danger)"
            }}
          >
            {status.text}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <NeuButton disabled={testing} onClick={() => void testConnection()}>
            <CheckCircle2 className="w-4 h-4" />{" "}
            {testing ? tr("Menguji…", "Testing…") : tr("Tes koneksi", "Test connection")}
          </NeuButton>
          <NeuButton variant="primary" onClick={() => void save()}>
            {form.id ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {form.id
              ? tr("Simpan perubahan", "Save changes")
              : tr("Simpan provider", "Save provider")}
          </NeuButton>
        </div>
      </GlassPanel>

      <GlassPanel className="p-5 flex flex-col gap-3">
        <h2 className="text-[16px] font-semibold m-0">
          {tr(
            `Provider tersambung (${providers.length})`,
            `Connected providers (${providers.length})`
          )}
        </h2>
        {providers.length === 0 ? (
          <p className="text-[13px] m-0" style={{ color: "var(--text-3)" }}>
            {tr(
              "Belum ada provider. Aplikasi tetap bisa dipakai dalam mode Tanpa LLM.",
              "No providers yet. The app still works in Without LLM mode."
            )}
          </p>
        ) : (
          <ul className="list-none p-0 m-0 flex flex-col gap-2">
            {providers.map((p) => (
              <li
                key={p.id}
                className="p-3.5 rounded-[14px] border flex flex-wrap items-center justify-between gap-3"
                style={{ background: "var(--bg)", borderColor: "var(--border)" }}
              >
                <div className="min-w-0">
                  <div className="font-semibold">{p.label}</div>
                  <div
                    className="font-mono-num text-[12px] break-all"
                    style={{ color: "var(--text-3)" }}
                  >
                    {p.defaultModel}
                    {p.defaultEffort ? ` · effort ${p.defaultEffort}` : ""} ·{" "}
                    {p.connection === "cli" && p.cliAgent
                      ? tr(
                          `login akun via ${CLI_AGENT_INFO[p.cliAgent].name}`,
                          `account sign-in via ${CLI_AGENT_INFO[p.cliAgent].name}`
                        )
                      : p.baseUrl}
                  </div>
                </div>
                <div className="flex gap-2">
                  <NeuButton
                    aria-label={tr(`Ubah ${p.label}`, `Edit ${p.label}`)}
                    onClick={() => startEdit(p)}
                  >
                    <Pencil className="w-4 h-4" />
                  </NeuButton>
                  <NeuButton
                    aria-label={tr(`Hapus ${p.label}`, `Remove ${p.label}`)}
                    onClick={() => void remove(p)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </NeuButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </GlassPanel>
    </div>
  );
}
