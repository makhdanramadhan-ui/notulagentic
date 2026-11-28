import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Download, Eye, EyeOff, Plus, RefreshCw, Trash2, Wand2 } from "lucide-react";
import type { ProviderProfile } from "@notulagentic/shared";
import { TRANSLATIONS } from "../i18n/translations";
import { useUiStore } from "../store/uiStore";
import type { ProviderPresetInfo, UpdateState } from "../vite-env";
import { GlassPanel, NeuButton, NeuSegmented, NeuToggle } from "../components/ui/Primitives";

export function SettingsScreen({ onOpenWizard }: { onOpenWizard: () => void }) {
  const {
    lang,
    reducedTransparency,
    reducedMotion,
    setLang,
    setReducedTransparency,
    setReducedMotion,
    pushToast
  } = useUiStore();
  const t = TRANSLATIONS[lang];

  const [tab, setTab] = useState<"models" | "privacy" | "appearance" | "about">("models");
  const [presets, setPresets] = useState<ProviderPresetInfo[]>([]);
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [localDetected, setLocalDetected] = useState<{
    ollama: { available: boolean; models: string[] };
    lmstudio: { available: boolean; models: string[] };
  } | null>(null);

  const [selectedPreset, setSelectedPreset] = useState<string>("ollama");
  const [label, setLabel] = useState("Ollama Lokal");
  const [baseUrl, setBaseUrl] = useState("http://127.0.0.1:11434/v1");
  const [model, setModel] = useState("qwen2.5:7b");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [updateState, setUpdateState] = useState<UpdateState | null>(null);

  const load = useCallback(async () => {
    const [p, saved, local, upd] = await Promise.all([
      window.notulagentic.getLlmPresets(),
      window.notulagentic.listProviders(),
      window.notulagentic.detectLocalLlm(),
      window.notulagentic.getUpdateState()
    ]);
    setPresets(p);
    setProviders(saved);
    setLocalDetected(local);
    setUpdateState(upd);
  }, []);

  useEffect(() => {
    void load();
    return window.notulagentic.onUpdateState(setUpdateState);
  }, [load]);

  function handlePresetChange(presetId: string) {
    setSelectedPreset(presetId);
    const found = presets.find((p) => p.id === presetId);
    if (found) {
      setLabel(found.label);
      setBaseUrl(found.baseUrl);
      setModel(found.defaultModel);
      setTestResult(null);
    }
  }

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const preset = presets.find((p) => p.id === selectedPreset);
      const res = await window.notulagentic.testLlmConnection({
        profile: {
          id: "test-temp",
          preset: (preset?.id ?? "custom") as ProviderProfile["preset"],
          label,
          baseUrl,
          defaultModel: model,
          supportsJsonMode: preset?.supportsJsonMode ?? false
        },
        apiKey: apiKey.trim() || undefined
      });
      setTestResult(`Terhubung (${res.latencyMs} ms): ${res.reply}`);
    } catch (err) {
      setTestResult(`Gagal: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setTesting(false);
    }
  }

  async function handleSaveProvider() {
    try {
      const preset = presets.find((p) => p.id === selectedPreset);
      const id = `prov-${Date.now()}`;
      await window.notulagentic.saveProvider({
        profile: {
          id,
          preset: (preset?.id ?? "custom") as ProviderProfile["preset"],
          label: label.trim() || "Provider",
          baseUrl: baseUrl.trim(),
          defaultModel: model.trim() || "default",
          contextWindow: preset?.defaultContextWindow ?? 8000,
          supportsJsonMode: preset?.supportsJsonMode ?? false,
          supportsTranscription: preset?.supportsTranscription ?? false
        },
        apiKey: apiKey.trim() || undefined
      });
      setApiKey("");
      pushToast("success", "Profil provider tersimpan (kunci terenkripsi via safeStorage).");
      await load();
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDeleteProvider(p: ProviderProfile) {
    await window.notulagentic.deleteProvider(p.id, p.apiKeyRef);
    pushToast("success", `Provider ${p.label} dihapus.`);
    await load();
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold m-0">Pengaturan</h1>
        <NeuButton onClick={onOpenWizard}>
          <Wand2 className="w-4 h-4" /> Buka Wizard Awal
        </NeuButton>
      </div>

      <NeuSegmented
        ariaLabel="Bagian pengaturan"
        value={tab}
        onChange={setTab}
        options={[
          { value: "models", label: "Mode & Model" },
          { value: "privacy", label: "Privasi" },
          { value: "appearance", label: t.navSettings },
          { value: "about", label: "Tentang" }
        ]}
      />

      {tab === "models" ? (
        <div className="flex flex-col gap-5">
          {localDetected ? (
            <GlassPanel className="p-4 flex flex-wrap gap-4 text-[13px]">
              <span>
                Ollama lokal:{" "}
                <strong>
                  {localDetected.ollama.available
                    ? `Aktif (${localDetected.ollama.models.length} model)`
                    : "Tidak terdeteksi"}
                </strong>
              </span>
              <span>
                LM Studio lokal:{" "}
                <strong>
                  {localDetected.lmstudio.available
                    ? `Aktif (${localDetected.lmstudio.models.length} model)`
                    : "Tidak terdeteksi"}
                </strong>
              </span>
            </GlassPanel>
          ) : null}

          <GlassPanel className="p-5 flex flex-col gap-3">
            <h2 className="text-[16px] font-semibold m-0">Tambah Provider LLM</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-[13px]">
                Preset Provider
                <select
                  value={selectedPreset}
                  onChange={(e) => handlePresetChange(e.target.value)}
                  className="neu-inset px-3 py-2 min-h-[40px]"
                >
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} ({p.category})
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[13px]">
                Nama profil
                <input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="neu-inset px-3 py-2 min-h-[40px]"
                />
              </label>
              <label className="flex flex-col gap-1 text-[13px]">
                Base URL (OpenAI-compatible)
                <input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  className="neu-inset px-3 py-2 min-h-[40px] font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-1 text-[13px]">
                Nama model
                <input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="neu-inset px-3 py-2 min-h-[40px] font-mono-num"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1 text-[13px]">
              API Key (opsional untuk lokal; disimpan terenkripsi via OS safeStorage, tidak pernah masuk n8n)
              <div className="flex gap-2">
                <input
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-..."
                  className="neu-inset px-3 py-2 min-h-[40px] flex-1 font-mono-num"
                />
                <NeuButton
                  aria-label={showKey ? "Sembunyikan API key" : "Tampilkan API key"}
                  onClick={() => setShowKey(!showKey)}
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </NeuButton>
              </div>
            </label>

            {testResult ? (
              <div className="text-[13px] font-mono-num p-3 rounded-[12px]" style={{ background: "var(--bg)" }}>
                {testResult}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <NeuButton disabled={testing} onClick={() => void handleTest()}>
                <CheckCircle2 className="w-4 h-4" /> {testing ? "Menguji..." : "Tes koneksi"}
              </NeuButton>
              <NeuButton variant="primary" onClick={() => void handleSaveProvider()}>
                <Plus className="w-4 h-4" /> Simpan provider
              </NeuButton>
            </div>
          </GlassPanel>

          <GlassPanel className="p-5 flex flex-col gap-3">
            <h2 className="text-[16px] font-semibold m-0">Provider Tersimpan</h2>
            {providers.length === 0 ? (
              <p className="text-[13px] m-0" style={{ color: "var(--text-3)" }}>
                Belum ada provider LLM tersimpan. Aplikasi berjalan dalam mode Tanpa LLM.
              </p>
            ) : (
              <ul className="list-none p-0 m-0 flex flex-col gap-2">
                {providers.map((p) => (
                  <li
                    key={p.id}
                    className="p-3.5 rounded-[14px] border flex flex-wrap items-center justify-between gap-3"
                    style={{ background: "var(--bg)", borderColor: "var(--border)" }}
                  >
                    <div>
                      <div className="font-semibold">{p.label}</div>
                      <div className="font-mono-num text-[12px]" style={{ color: "var(--text-3)" }}>
                        {p.defaultModel} · {p.baseUrl}
                      </div>
                    </div>
                    <NeuButton
                      aria-label={`Hapus ${p.label}`}
                      onClick={() => void handleDeleteProvider(p)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </NeuButton>
                  </li>
                ))}
              </ul>
            )}
          </GlassPanel>
        </div>
      ) : null}

      {tab === "privacy" ? (
        <GlassPanel className="p-5 flex flex-col gap-3 text-[14px]">
          <h2 className="text-[16px] font-semibold m-0">Privasi & Telemetri</h2>
          <p className="m-0">
            Telemetri: <strong>Mati permanen</strong>. Tidak ada data yang keluar dari laptop pada
            mode Tanpa LLM maupun LLM lokal.
          </p>
          <p className="m-0" style={{ color: "var(--text-2)" }}>
            Pada mode LLM cloud, hanya teks terproses (atau ringkasan statistik untuk file XLSX/CSV)
            yang dikirim ke endpoint provider yang Anda pilih. Kunci API dienkripsi lewat OS
            safeStorage dan tidak pernah masuk ke n8n.
          </p>
        </GlassPanel>
      ) : null}

      {tab === "appearance" ? (
        <GlassPanel className="p-5 flex flex-col gap-4 max-w-lg">
          <div className="flex items-center justify-between">
            <span className="font-medium">{t.language}</span>
            <NeuSegmented
              ariaLabel={t.language}
              value={lang}
              onChange={setLang}
              options={[
                { value: "id", label: "Indonesia" },
                { value: "en", label: "English" }
              ]}
            />
          </div>
          <NeuToggle
            label={t.reducedTransparency}
            checked={reducedTransparency}
            onChange={setReducedTransparency}
          />
          <NeuToggle
            label={t.reducedMotion}
            checked={reducedMotion}
            onChange={setReducedMotion}
          />
        </GlassPanel>
      ) : null}

      {tab === "about" ? (
        <div className="flex flex-col gap-4">
          <GlassPanel className="p-5 flex flex-col gap-3 text-[14px]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold m-0">
                  NotulAgentic v{updateState?.currentVersion ?? "0.1.0"}
                </h2>
                <p className="m-0 mt-1 text-[13px]" style={{ color: "var(--text-3)" }}>
                  {updateState?.status === "checking"
                    ? "Memeriksa pembaruan di GitHub Releases..."
                    : updateState?.status === "available"
                      ? `Versi baru v${updateState.latestVersion} tersedia.`
                      : updateState?.status === "downloading"
                        ? `Mengunduh v${updateState.latestVersion}... ${updateState.progress ?? 0}%`
                        : updateState?.status === "downloaded"
                          ? `v${updateState.latestVersion} siap dipasang.`
                          : updateState?.status === "not-available"
                            ? "Aplikasi sudah menggunakan versi terbaru."
                            : updateState?.status === "error"
                              ? `Gagal memeriksa pembaruan: ${updateState.error}`
                              : "Pembaruan otomatis memeriksa GitHub Releases saat aplikasi dibuka."}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {updateState?.status === "available" ? (
                  <NeuButton
                    variant="primary"
                    onClick={() => void window.notulagentic.downloadUpdate()}
                  >
                    <Download className="w-4 h-4" /> Unduh Update
                  </NeuButton>
                ) : updateState?.status === "downloaded" ? (
                  <NeuButton
                    variant="primary"
                    onClick={() => void window.notulagentic.installUpdate()}
                  >
                    <RefreshCw className="w-4 h-4" /> Restart & Pasang
                  </NeuButton>
                ) : (
                  <NeuButton
                    disabled={
                      updateState?.status === "checking" || updateState?.status === "downloading"
                    }
                    onClick={() => void window.notulagentic.checkForUpdates()}
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${updateState?.status === "checking" ? "animate-spin" : ""}`}
                    />{" "}
                    Cek Pembaruan
                  </NeuButton>
                )}
              </div>
            </div>

            {updateState?.status === "downloading" ? (
              <div
                className="h-2 w-full rounded-full overflow-hidden"
                style={{ background: "var(--bg)" }}
              >
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{ width: `${updateState.progress ?? 0}%`, background: "var(--accent)" }}
                />
              </div>
            ) : null}
          </GlassPanel>

          <GlassPanel className="p-5 flex flex-col gap-2 text-[14px]">
            <h2 className="text-[16px] font-semibold m-0">Lisensi</h2>
            <p className="m-0">
              Kode sumber NotulAgentic berlisensi <strong>MIT</strong>.
            </p>
            <p className="m-0" style={{ color: "var(--text-2)" }}>
              Komponen n8n (v2.49.8) dibawa tanpa modifikasi di bawah n8n Sustainable Use License
              v1.0. Lihat berkas THIRD_PARTY_NOTICES.md di repositori.
            </p>
          </GlassPanel>
        </div>
      ) : null}
    </div>
  );
}
