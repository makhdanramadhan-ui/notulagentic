import { useState } from "react";
import { Cloud, Gift, Laptop, Network } from "lucide-react";
import type { PresetId } from "@notulagentic/shared";
import { TradeoffTable } from "../components/ui/DataViews";
import { Modal, NeuButton } from "../components/ui/Primitives";
import { useText } from "../i18n/useText";
import { useUiStore } from "../store/uiStore";
import { PROVIDER_GUIDES } from "./providers/providerGuides";

type Path = "local" | "free" | "router" | "paid";

const PATH_PRESET: Record<Path, PresetId> = {
  local: "ollama",
  free: "gemini",
  router: "9router",
  paid: "openai"
};

const STEP_COUNT = 4;

export function WelcomeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { lang, setLang, setScreen, setOnboarded } = useUiStore();
  const tr = useText();
  const [step, setStep] = useState(1);
  const [path, setPath] = useState<Path>("free");
  const [showTradeoff, setShowTradeoff] = useState(false);

  function finish(openProviders: boolean) {
    setOnboarded(true);
    setStep(1);
    onClose();
    if (openProviders) setScreen("providers");
  }

  const paths: Array<{ id: Path; icon: typeof Laptop; title: string; body: string }> = [
    {
      id: "free",
      icon: Gift,
      title: tr("Cloud gratis (paling mudah)", "Free cloud (easiest)"),
      body: tr(
        "Gemini, Groq, OpenRouter. Cukup daftar dan salin API key. Ada batas kuota harian.",
        "Gemini, Groq, OpenRouter. Sign up and copy an API key. Daily quota limits apply."
      )
    },
    {
      id: "local",
      icon: Laptop,
      title: tr("Lokal di laptop (paling privat)", "Local on your laptop (most private)"),
      body: tr(
        "Ollama atau LM Studio. Data tidak keluar dari laptop, butuh RAM 8 GB ke atas.",
        "Ollama or LM Studio. Data never leaves the laptop; needs 8 GB of RAM or more."
      )
    },
    {
      id: "router",
      icon: Network,
      title: "9Router",
      body: tr(
        "Satu API key untuk banyak akun (Claude, Codex, Gemini, dan lainnya) yang Anda sambungkan di 9Router.",
        "One API key for many accounts (Claude, Codex, Gemini, and more) that you connect in 9Router."
      )
    },
    {
      id: "paid",
      icon: Cloud,
      title: tr("Cloud berbayar", "Paid cloud"),
      body: tr(
        "OpenAI, Anthropic, DeepSeek, xAI, Mistral, dan lainnya. Bayar sesuai pemakaian.",
        "OpenAI, Anthropic, DeepSeek, xAI, Mistral, and more. Pay per use."
      )
    }
  ];

  return (
    <>
      <Modal
        open={open}
        title={tr(`Selamat datang (${step}/${STEP_COUNT})`, `Welcome (${step}/${STEP_COUNT})`)}
        onClose={() => finish(false)}
      >
        <div className="flex flex-col gap-5">
          {step === 1 ? (
            <div className="flex flex-col gap-4">
              <h3 className="text-[18px] font-bold m-0">
                {tr("Selamat datang di NotulAgentic", "Welcome to NotulAgentic")}
              </h3>
              <p className="m-0 text-[14px]" style={{ color: "var(--text-2)" }}>
                {tr(
                  "Pilih bahasa tampilan. Bisa diganti kapan saja di menu Tampilan.",
                  "Choose the display language. You can change it any time under Appearance."
                )}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    { value: "id", label: "Bahasa Indonesia" },
                    { value: "en", label: "English" }
                  ] as const
                ).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={lang === option.value}
                    onClick={() => setLang(option.value)}
                    className="p-4 rounded-[16px] text-left text-[16px] font-semibold cursor-pointer"
                    style={{
                      background: "var(--bg)",
                      border: `2px solid ${lang === option.value ? "var(--accent)" : "var(--border)"}`
                    }}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="flex flex-col gap-3 text-[14px]">
              <h3 className="text-[18px] font-bold m-0">
                {tr("Apa yang bisa dilakukan", "What it does")}
              </h3>
              <p className="m-0" style={{ color: "var(--text-2)" }}>
                {tr(
                  "Tarik file ke Beranda: dokumen, spreadsheet, rekaman rapat, atau ekspor chat WhatsApp. NotulAgentic membuat ringkasan, tugas, dan keputusan, dan setiap poin punya rujukan ke sumbernya.",
                  "Drop a file on Home: a document, spreadsheet, meeting recording, or WhatsApp chat export. NotulAgentic produces a summary, tasks, and decisions, and every point links back to its source."
                )}
              </p>
              <div className="p-4 rounded-[14px] flex flex-col gap-2" style={{ background: "var(--bg)" }}>
                <strong>{tr("Apa itu LLM?", "What is an LLM?")}</strong>
                <p className="m-0" style={{ color: "var(--text-2)" }}>
                  {tr(
                    "LLM (Large Language Model) adalah AI yang bisa membaca dan menulis seperti manusia, sejenis ChatGPT, Gemini, atau Claude. Di NotulAgentic, AI ini bertugas seperti asisten: membaca file Anda, memahami maksudnya, lalu menuliskan ringkasan, daftar tugas, dan keputusan dengan bahasa yang rapi.",
                    "An LLM (Large Language Model) is an AI that can read and write like a person, like ChatGPT, Gemini, or Claude. In NotulAgentic it works like an assistant: it reads your file, understands what it means, then writes a clean summary, task list, and decisions."
                  )}
                </p>
                <p className="m-0" style={{ color: "var(--text-2)" }}>
                  {tr(
                    "Hasilnya jauh lebih bagus daripada tanpa LLM: tanpa AI, aplikasi hanya bisa menyalin kalimat yang dianggap penting. Dengan AI, isi file benar-benar dipahami, jadi tugas yang disebut secara tidak langsung pun ikut tertangkap, dan Anda bisa bertanya lewat Chat. Setiap poin tetap diberi rujukan ke sumbernya supaya mudah dicek.",
                    "The results are far better than without an LLM: without AI the app can only copy sentences it considers important. With AI the file is actually understood, so even tasks mentioned indirectly are caught, and you can ask questions in Chat. Every point still links to its source so you can check it."
                  )}
                </p>
              </div>
              <ul className="m-0 pl-5 flex flex-col gap-1.5">
                <li>
                  <strong>{tr("Tanpa LLM", "Without LLM")}</strong>:{" "}
                  {tr(
                    "langsung bisa dipakai, 100% offline dan gratis. Ringkasan berupa kalimat penting yang diambil dari file.",
                    "works right away, 100% offline and free. The summary is the key sentences taken from the file."
                  )}
                </li>
                <li>
                  <strong>{tr("Dengan LLM", "With an LLM")}</strong>:{" "}
                  {tr(
                    "ringkasan ditulis ulang lebih padat, tugas dan keputusan lebih lengkap, plus Chat untuk bertanya tentang hasil. Butuh provider LLM.",
                    "the summary is rewritten more concisely, tasks and decisions are more complete, and Chat lets you ask about results. Needs an LLM provider."
                  )}
                </li>
              </ul>
              <div>
                <NeuButton onClick={() => setShowTradeoff(true)}>
                  {tr("Lihat perbedaannya", "Compare the modes")}
                </NeuButton>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="flex flex-col gap-4 text-[14px]">
              <h3 className="text-[18px] font-bold m-0">
                {tr("Cara memakai LLM", "How to use an LLM")}
              </h3>
              <p className="m-0" style={{ color: "var(--text-2)" }}>
                {tr(
                  "LLM adalah model AI yang menulis ringkasan. Pilih salah satu cara di bawah untuk melihat langkahnya. Kalau belum yakin, mulai dari Cloud gratis.",
                  "An LLM is the AI model that writes summaries. Pick an option below to see the steps. If unsure, start with Free cloud."
                )}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {paths.map((p) => {
                  const Icon = p.icon;
                  const active = path === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPath(p.id)}
                      className="p-3.5 rounded-[14px] text-left cursor-pointer flex flex-col gap-1"
                      style={{
                        background: "var(--bg)",
                        border: `2px solid ${active ? "var(--accent)" : "var(--border)"}`
                      }}
                    >
                      <span className="font-semibold flex items-center gap-2">
                        <Icon className="w-4 h-4" /> {p.title}
                      </span>
                      <span className="text-[12px]" style={{ color: "var(--text-2)" }}>
                        {p.body}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div
                className="p-4 rounded-[14px] flex flex-col gap-2"
                style={{ background: "var(--bg)" }}
              >
                <div className="font-semibold">{tr("Langkahnya", "Steps")}</div>
                <ol className="m-0 pl-5 list-decimal flex flex-col gap-1.5" style={{ color: "var(--text-2)" }}>
                  <li>
                    {tr(
                      "Buka menu Konek Provider di sidebar, tab Provider.",
                      "Open Connect Provider in the sidebar, Providers tab."
                    )}
                  </li>
                  <li>
                    {tr(
                      `Pilih provider (contoh: ${paths.find((p) => p.id === path)?.title}). Petunjuk lengkap dan tombol ambil API key muncul di sana.`,
                      `Choose a provider (for example: ${paths.find((p) => p.id === path)?.title}). Full instructions and a get-API-key button appear there.`
                    )}
                  </li>
                  {PROVIDER_GUIDES[PATH_PRESET[path]].steps[lang].map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                  <li>
                    {tr(
                      "Opsional: di tab Model per workflow, pilih model untuk Dokumen, Data, Rapat, dan Chat.",
                      "Optional: in the Model per workflow tab, pick a model for Documents, Data, Meetings, and Chat."
                    )}
                  </li>
                </ol>
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="flex flex-col gap-2 text-[14px]">
              <h3 className="text-[18px] font-bold m-0">{tr("Siap dipakai", "Ready to go")}</h3>
              <p className="m-0" style={{ color: "var(--text-2)" }}>
                {tr(
                  "Anda bisa langsung memakai mode Tanpa LLM, atau menyambungkan provider sekarang. Panduan ini bisa dibuka lagi dari menu Tampilan.",
                  "You can start in Without LLM mode or connect a provider now. Reopen this guide any time from Appearance."
                )}
              </p>
            </div>
          ) : null}

          <div
            className="flex items-center justify-between pt-3 border-t"
            style={{ borderColor: "var(--border)" }}
          >
            <NeuButton disabled={step === 1} onClick={() => setStep((s) => Math.max(1, s - 1))}>
              {tr("Sebelumnya", "Back")}
            </NeuButton>
            {step < STEP_COUNT ? (
              <NeuButton variant="primary" onClick={() => setStep((s) => s + 1)}>
                {tr("Lanjut", "Next")}
              </NeuButton>
            ) : (
              <div className="flex flex-wrap gap-2 justify-end">
                <NeuButton onClick={() => finish(false)}>
                  {tr("Mulai tanpa LLM", "Start without LLM")}
                </NeuButton>
                <NeuButton variant="primary" onClick={() => finish(true)}>
                  {tr("Sambungkan provider", "Connect a provider")}
                </NeuButton>
              </div>
            )}
          </div>
        </div>
      </Modal>

      <Modal
        open={showTradeoff}
        title={tr("Perbandingan mode", "Mode comparison")}
        onClose={() => setShowTradeoff(false)}
      >
        <TradeoffTable />
      </Modal>
    </>
  );
}
