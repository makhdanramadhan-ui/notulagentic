import { useState } from "react";
import { Lock } from "lucide-react";
import { useUiStore } from "../store/uiStore";
import { GlassPanel, Modal, NeuButton, NeuSegmented } from "../components/ui/Primitives";
import { TradeoffTable } from "../components/ui/DataViews";

export function WizardScreen({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { lang, setLang, setScreen } = useUiStore();
  const [step, setStep] = useState(1);
  const [useLlm, setUseLlm] = useState(false);
  const [sourceKind, setSourceKind] = useState<"local" | "free" | "paid">("local");
  const [showTradeoff, setShowTradeoff] = useState(false);

  async function finishWizard(openSettings: boolean) {
    await window.notulagentic.setSetting("onboardingCompleted", true);
    onClose();
    if (openSettings) setScreen("settings");
  }

  return (
    <>
      <Modal open={open} title={`Penyiapan Awal (${step}/6)`} onClose={() => void finishWizard(false)}>
        <div className="flex flex-col gap-5">
          {step === 1 ? (
            <div className="flex flex-col gap-3">
              <h3 className="text-[18px] font-bold m-0">Selamat datang di NotulAgentic</h3>
              <p className="m-0 text-[14px]" style={{ color: "var(--text-2)" }}>
                Rangkum rapat, dokumen, data, dan chat kantor. Bisa tanpa AI, bisa dengan model apa
                pun. Lokal, open source, workflow bisa diubah.
              </p>
              <div className="flex items-center justify-between pt-2">
                <span className="font-medium">Bahasa antarmuka</span>
                <NeuSegmented
                  ariaLabel="Pilih bahasa"
                  value={lang}
                  onChange={setLang}
                  options={[
                    { value: "id", label: "Indonesia" },
                    { value: "en", label: "English" }
                  ]}
                />
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="flex flex-col gap-4">
              <h3 className="text-[18px] font-bold m-0">Mau pakai LLM?</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setUseLlm(false)}
                  className="p-4 rounded-[16px] border text-left cursor-pointer"
                  style={{
                    background: "var(--bg)",
                    borderColor: !useLlm ? "var(--accent)" : "var(--border)",
                    borderWidth: !useLlm ? 2 : 1
                  }}
                >
                  <div className="font-bold">Tanpa LLM</div>
                  <div className="text-[13px] mt-1" style={{ color: "var(--text-2)" }}>
                    100% offline, deterministik, gratis, ringan, tanpa API key.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setUseLlm(true)}
                  className="p-4 rounded-[16px] border text-left cursor-pointer"
                  style={{
                    background: "var(--bg)",
                    borderColor: useLlm ? "var(--accent)" : "var(--border)",
                    borderWidth: useLlm ? 2 : 1
                  }}
                >
                  <div className="font-bold">Dengan LLM</div>
                  <div className="text-[13px] mt-1" style={{ color: "var(--text-2)" }}>
                    Ringkasan abstraktif, keputusan & tugas kontekstual dengan rujukan sumber.
                  </div>
                </button>
              </div>
              <div>
                <NeuButton onClick={() => setShowTradeoff(true)}>Lihat perbedaannya</NeuButton>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="flex flex-col gap-3">
              <h3 className="text-[18px] font-bold m-0">Pilih Sumber Model</h3>
              <div className="grid grid-cols-1 gap-3">
                <button
                  type="button"
                  onClick={() => setSourceKind("local")}
                  className="p-4 rounded-[14px] border text-left cursor-pointer flex items-center justify-between"
                  style={{
                    background: "var(--bg)",
                    borderColor: sourceKind === "local" ? "var(--accent)" : "var(--border)"
                  }}
                >
                  <div>
                    <div className="font-bold flex items-center gap-1.5">
                      <Lock className="w-4 h-4" /> Lokal (Ollama / LM Studio)
                    </div>
                    <div className="text-[13px]" style={{ color: "var(--text-2)" }}>
                      Data tidak keluar dari laptop.
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setSourceKind("free")}
                  className="p-4 rounded-[14px] border text-left cursor-pointer"
                  style={{
                    background: "var(--bg)",
                    borderColor: sourceKind === "free" ? "var(--accent)" : "var(--border)"
                  }}
                >
                  <div className="font-bold">Cloud gratis (Groq / Gemini / OpenRouter)</div>
                  <div className="text-[13px]" style={{ color: "var(--text-2)" }}>
                    Kuota dan ketentuan gratis ditentukan provider dan dapat berubah.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setSourceKind("paid")}
                  className="p-4 rounded-[14px] border text-left cursor-pointer"
                  style={{
                    background: "var(--bg)",
                    borderColor: sourceKind === "paid" ? "var(--accent)" : "var(--border)"
                  }}
                >
                  <div className="font-bold">Cloud berbayar (OpenAI / Anthropic / DeepSeek / Mistral)</div>
                  <div className="text-[13px]" style={{ color: "var(--text-2)" }}>
                    API key disimpan terenkripsi via OS safeStorage.
                  </div>
                </button>
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <GlassPanel className="p-4 text-[14px]">
              Anda bisa mengatur profil provider ({sourceKind}), menempel API key, dan menguji
              koneksi langsung di menu <strong>Pengaturan → Mode & Model</strong> setelah wizard ini.
            </GlassPanel>
          ) : null}

          {step === 5 ? (
            <div className="flex flex-col gap-2 text-[14px]">
              <h3 className="text-[18px] font-bold m-0">Transkripsi Rapat</h3>
              <p className="m-0" style={{ color: "var(--text-2)" }}>
                Opsi transkripsi audio lokal (whisper.cpp) atau lewat provider akan tersedia di M4.
                Untuk saat ini Anda dapat melewati langkah ini.
              </p>
            </div>
          ) : null}

          {step === 6 ? (
            <div className="flex flex-col gap-2 text-[14px]">
              <h3 className="text-[18px] font-bold m-0">Siap digunakan</h3>
              <p className="m-0">
                Mode awal: <strong>{useLlm ? `Dengan LLM (${sourceKind})` : "Tanpa LLM (Deterministik)"}</strong>.
                Semua pilihan bisa diubah kapan saja di Pengaturan.
              </p>
            </div>
          ) : null}

          <div className="flex items-center justify-between pt-3 border-t" style={{ borderColor: "var(--border)" }}>
            <NeuButton
              disabled={step === 1}
              onClick={() => setStep((s) => (s === 5 && !useLlm ? 2 : Math.max(1, s - 1)))}
            >
              Sebelumnya
            </NeuButton>
            {step < 6 ? (
              <NeuButton
                variant="primary"
                onClick={() => setStep((s) => (s === 2 && !useLlm ? 5 : s + 1))}
              >
                Lanjut
              </NeuButton>
            ) : (
              <div className="flex gap-2">
                {useLlm ? (
                  <NeuButton onClick={() => void finishWizard(true)}>Atur Provider Sekarang</NeuButton>
                ) : null}
                <NeuButton variant="primary" onClick={() => void finishWizard(false)}>
                  Mulai
                </NeuButton>
              </div>
            )}
          </div>
        </div>
      </Modal>

      <Modal open={showTradeoff} title="Perbandingan Mode" onClose={() => setShowTradeoff(false)}>
        <TradeoffTable />
      </Modal>
    </>
  );
}
