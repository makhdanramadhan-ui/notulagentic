import { useCallback, useEffect, useRef, useState } from "react";
import {
  Archive,
  FileText,
  Loader2,
  MessageSquarePlus,
  Paperclip,
  Send,
  Trash2
} from "lucide-react";
import type {
  ChatSession,
  ChatSessionDetail,
  JobRecord,
  ProviderProfile,
  Skill
} from "@notulagentic/shared";
import { ModelPicker, formatTokens } from "../../components/ModelPicker";
import { GlassPanel, NeuButton } from "../../components/ui/Primitives";
import { useText } from "../../i18n/useText";
import { errorText } from "../../lib/errorText";
import { useUiStore } from "../../store/uiStore";
import { useSkillText } from "./SkillsPanel";

const AUTO_COMPACT_PERCENT = 85;

function withBold(text: string) {
  return text
    .split(/(\*\*[^*\n]+\*\*)/g)
    .map((part, i) =>
      part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
        <strong key={i}>{part.slice(2, -2)}</strong>
      ) : (
        part
      )
    );
}

export function ChatPanel({
  providers,
  skills,
  onOpenProviders
}: {
  providers: ProviderProfile[];
  skills: Skill[];
  onOpenProviders: () => void;
}) {
  const tr = useText();
  const skillText = useSkillText();
  const pushToast = useUiStore((s) => s.pushToast);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [detail, setDetail] = useState<ChatSessionDetail | null>(null);
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<"send" | "compact" | null>(null);
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [showAttach, setShowAttach] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const refreshSessions = useCallback(async () => {
    setSessions(await window.notulagentic.listChatSessions());
  }, []);

  useEffect(() => {
    void refreshSessions();
    void window.notulagentic.listJobs({ status: "completed" }).then(setJobs);
  }, [refreshSessions]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [detail?.messages.length, pendingText]);

  async function run(action: () => Promise<ChatSessionDetail>) {
    try {
      const next = await action();
      setDetail(next);
      await refreshSessions();
      return true;
    } catch (err) {
      pushToast("error", errorText(err));
      return false;
    }
  }

  async function createSession() {
    const first = providers[0];
    if (!first) return;
    await run(() =>
      window.notulagentic.createChatSession({
        title: tr("Sesi baru", "New session"),
        profileId: first.id,
        model: first.defaultModel,
        effort: first.defaultEffort
      })
    );
  }

  async function send() {
    const content = input.trim();
    if (!detail || !content || busy) return;
    setBusy("send");
    setPendingText(content);
    setInput("");
    const ok = await run(() => window.notulagentic.sendChatMessage(detail.session.id, content));
    if (!ok) setInput(content);
    setPendingText(null);
    setBusy(null);
  }

  async function compact() {
    if (!detail || busy) return;
    setBusy("compact");
    await run(() => window.notulagentic.compactChatSession(detail.session.id));
    setBusy(null);
  }

  async function remove(session: ChatSession) {
    await window.notulagentic.deleteChatSession(session.id);
    if (detail?.session.id === session.id) setDetail(null);
    await refreshSessions();
  }

  if (providers.length === 0) {
    return (
      <GlassPanel className="p-6 flex flex-col gap-3 items-start text-[14px]">
        <p className="m-0">
          {tr(
            "Chat butuh minimal satu provider LLM. Sambungkan provider dulu (gratis pun bisa, misalnya Groq, Gemini, atau Ollama lokal).",
            "Chat needs at least one LLM provider. Connect one first (free options work, such as Groq, Gemini, or local Ollama)."
          )}
        </p>
        <NeuButton variant="primary" onClick={onOpenProviders}>
          {tr("Sambungkan provider", "Connect a provider")}
        </NeuButton>
      </GlassPanel>
    );
  }

  const session = detail?.session;
  const context = detail?.context;
  const meterColor =
    context?.percent == null
      ? "var(--accent)"
      : context.percent >= AUTO_COMPACT_PERCENT
        ? "var(--danger)"
        : context.percent >= 60
          ? "var(--warn)"
          : "var(--accent-2)";

  return (
    <div className="flex flex-col lg:flex-row gap-4 min-h-[560px]">
      <GlassPanel className="p-3 lg:w-[240px] shrink-0 flex flex-col gap-2">
        <NeuButton variant="primary" onClick={() => void createSession()}>
          <MessageSquarePlus className="w-4 h-4" /> {tr("Sesi baru", "New session")}
        </NeuButton>
        {sessions.length === 0 ? (
          <p className="m-0 p-2 text-[12px]" style={{ color: "var(--text-3)" }}>
            {tr("Belum ada sesi.", "No sessions yet.")}
          </p>
        ) : null}
        <ul className="list-none p-0 m-0 flex flex-col gap-1 overflow-y-auto max-h-[520px]">
          {sessions.map((s) => {
            const active = s.id === session?.id;
            return (
              <li key={s.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void run(() => window.notulagentic.getChatSession(s.id))}
                  className="flex-1 min-w-0 text-left px-3 py-2 rounded-[10px] border-0 cursor-pointer"
                  style={{
                    background: active ? "var(--accent)" : "transparent",
                    color: active ? "var(--accent-text)" : "var(--text)"
                  }}
                >
                  <div className="text-[13px] font-medium truncate">{s.title}</div>
                  <div className="text-[11px] truncate opacity-75 font-mono-num">{s.model}</div>
                </button>
                <button
                  type="button"
                  aria-label={tr(`Hapus sesi ${s.title}`, `Delete session ${s.title}`)}
                  onClick={() => void remove(s)}
                  className="p-1.5 rounded-lg border-0 bg-transparent cursor-pointer"
                  style={{ color: "var(--text-3)" }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      </GlassPanel>

      {!session || !context ? (
        <GlassPanel className="flex-1 p-6 flex items-center justify-center text-center text-[14px]">
          <p className="m-0 max-w-md" style={{ color: "var(--text-2)" }}>
            {tr(
              "Pilih atau buat sesi. Tiap sesi punya model, effort, skill, dan lampiran sendiri, dan riwayatnya tersimpan di laptop ini.",
              "Pick or create a session. Each session has its own model, effort, skills, and attachments, and its history is stored on this laptop."
            )}
          </p>
        </GlassPanel>
      ) : (
        <div className="flex-1 min-w-0 flex flex-col gap-3">
          <GlassPanel className="p-4 flex flex-col gap-3">
            <ModelPicker
              providers={providers}
              value={{ profileId: session.profileId, model: session.model, effort: session.effort }}
              onChange={(next) =>
                next &&
                void run(() =>
                  window.notulagentic.updateChatSession(session.id, {
                    profileId: next.profileId,
                    model: next.model,
                    effort: next.effort ?? null
                  })
                )
              }
            />

            <div className="flex flex-col gap-1.5">
              <div className="text-[12px]" style={{ color: "var(--text-3)" }}>
                {tr("Skill aktif", "Active skills")}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {skills.map((skill) => {
                  const on = session.skillIds.includes(skill.id);
                  return (
                    <button
                      key={skill.id}
                      type="button"
                      aria-pressed={on}
                      title={skillText(skill).description}
                      onClick={() =>
                        void run(() =>
                          window.notulagentic.updateChatSession(session.id, {
                            skillIds: on
                              ? session.skillIds.filter((id) => id !== skill.id)
                              : [...session.skillIds, skill.id]
                          })
                        )
                      }
                      className="px-3 py-1.5 rounded-full text-[12px] font-medium border cursor-pointer"
                      style={{
                        background: on ? "var(--accent)" : "var(--bg)",
                        color: on ? "var(--accent-text)" : "var(--text-2)",
                        borderColor: on ? "var(--accent)" : "var(--border)"
                      }}
                    >
                      {skillText(skill).name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div
                className="flex items-center justify-between gap-2 text-[12px]"
                style={{ color: "var(--text-3)" }}
              >
                <span>
                  {tr("Hasil yang dilampirkan sebagai konteks", "Results attached as context")}
                </span>
                <NeuButton onClick={() => setShowAttach(!showAttach)}>
                  <Paperclip className="w-3.5 h-3.5" />{" "}
                  {showAttach ? tr("Tutup", "Close") : tr("Lampirkan", "Attach")}
                </NeuButton>
              </div>
              {session.attachedJobIds.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {session.attachedJobIds.map((jobId) => (
                    <span
                      key={jobId}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px]"
                      style={{ background: "var(--bg)" }}
                    >
                      <FileText className="w-3 h-3" />
                      {jobs.find((j) => j.id === jobId)?.fileName ?? jobId}
                    </span>
                  ))}
                </div>
              ) : null}
              {showAttach ? (
                <ul
                  className="list-none p-2 m-0 flex flex-col gap-1 max-h-[180px] overflow-y-auto rounded-[12px]"
                  style={{ background: "var(--bg)" }}
                >
                  {jobs.length === 0 ? (
                    <li className="text-[12px] p-1" style={{ color: "var(--text-3)" }}>
                      {tr("Belum ada hasil di Riwayat.", "No results in History yet.")}
                    </li>
                  ) : null}
                  {jobs.map((job) => {
                    const attached = session.attachedJobIds.includes(job.id);
                    return (
                      <li key={job.id}>
                        <label className="flex items-center gap-2 text-[13px] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={attached}
                            onChange={() =>
                              void run(() =>
                                window.notulagentic.updateChatSession(session.id, {
                                  attachedJobIds: attached
                                    ? session.attachedJobIds.filter((id) => id !== job.id)
                                    : [...session.attachedJobIds, job.id]
                                })
                              )
                            }
                          />
                          <span className="truncate">{job.fileName}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span style={{ color: "var(--text-2)" }}>
                  {tr("Context", "Context")}:{" "}
                  <strong className="font-mono-num">
                    {formatTokens(context.usedTokens)}
                    {context.contextWindow ? ` / ${formatTokens(context.contextWindow)}` : ""}
                  </strong>
                  {context.percent != null ? ` (${context.percent}%)` : ""}
                  <span style={{ color: "var(--text-3)" }}>
                    {" "}
                    · {tr("sistem", "system")} {formatTokens(context.breakdown.system)} · skill{" "}
                    {formatTokens(context.breakdown.skills)} · {tr("lampiran", "attachments")}{" "}
                    {formatTokens(context.breakdown.attachments)} · {tr("riwayat", "history")}{" "}
                    {formatTokens(context.breakdown.history)}
                  </span>
                </span>
                <NeuButton
                  disabled={busy !== null || detail.messages.length < 2}
                  onClick={() => void compact()}
                >
                  {busy === "compact" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Archive className="w-3.5 h-3.5" />
                  )}
                  Compact
                </NeuButton>
              </div>
              <div
                className="h-2 rounded-full overflow-hidden"
                style={{ background: "var(--bg)" }}
                role="meter"
                aria-label={tr("Pemakaian context", "Context usage")}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={context.percent ?? 0}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(2, context.percent ?? 0)}%`, background: meterColor }}
                />
              </div>
              <div className="text-[11px]" style={{ color: "var(--text-3)" }}>
                {tr(
                  `Perkiraan token. Saat mencapai ${AUTO_COMPACT_PERCENT}%, riwayat lama otomatis diringkas (compact) sebelum pesan berikutnya dikirim.`,
                  `Estimated tokens. At ${AUTO_COMPACT_PERCENT}%, older history is compacted automatically before the next message is sent.`
                )}
              </div>
            </div>
          </GlassPanel>

          <GlassPanel className="flex-1 p-4 flex flex-col gap-3 min-h-[320px]">
            <div
              ref={scrollRef}
              className="flex-1 overflow-y-auto flex flex-col gap-3 max-h-[480px] pr-1"
            >
              {detail.messages.length === 0 && !pendingText ? (
                <p className="m-0 text-[13px] text-center py-10" style={{ color: "var(--text-3)" }}>
                  {tr(
                    'Tanyakan apa saja, misalnya "Ringkas lampiran ini jadi 5 poin" atau "Buatkan email tindak lanjut".',
                    'Ask anything, for example "Summarize this attachment in 5 points" or "Draft a follow-up email".'
                  )}
                </p>
              ) : null}
              {detail.messages.map((m) =>
                m.kind === "compact" ? (
                  <details
                    key={m.id}
                    className="rounded-[12px] p-3 text-[12px]"
                    style={{ background: "var(--bg)" }}
                  >
                    <summary
                      className="cursor-pointer font-medium"
                      style={{ color: "var(--text-2)" }}
                    >
                      {tr(
                        "Percakapan sebelumnya diringkas (compact)",
                        "Earlier conversation compacted"
                      )}
                    </summary>
                    <div className="whitespace-pre-wrap mt-2" style={{ color: "var(--text-2)" }}>
                      {withBold(m.content)}
                    </div>
                  </details>
                ) : (
                  <div
                    key={m.id}
                    className={`max-w-[85%] px-4 py-2.5 rounded-[16px] text-[14px] whitespace-pre-wrap break-words ${m.role === "user" ? "self-end" : "self-start"}`}
                    style={{
                      background: m.role === "user" ? "var(--accent)" : "var(--bg)",
                      color: m.role === "user" ? "var(--accent-text)" : "var(--text)"
                    }}
                  >
                    {m.role === "assistant" ? withBold(m.content) : m.content}
                  </div>
                )
              )}
              {pendingText ? (
                <>
                  <div
                    className="max-w-[85%] self-end px-4 py-2.5 rounded-[16px] text-[14px] whitespace-pre-wrap break-words opacity-80"
                    style={{ background: "var(--accent)", color: "var(--accent-text)" }}
                  >
                    {pendingText}
                  </div>
                  <div
                    className="self-start flex items-center gap-2 text-[13px]"
                    style={{ color: "var(--text-3)" }}
                  >
                    <Loader2 className="w-4 h-4 animate-spin" />{" "}
                    {tr(`${session.model} sedang menjawab…`, `${session.model} is replying…`)}
                  </div>
                </>
              ) : null}
            </div>
            <div className="flex gap-2 items-end">
              <textarea
                value={input}
                rows={2}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }}
                placeholder={tr(
                  "Tulis pesan… (Enter kirim, Shift+Enter baris baru)",
                  "Write a message… (Enter to send, Shift+Enter for a new line)"
                )}
                className="neu-inset flex-1 px-3 py-2 text-[14px] resize-none"
              />
              <NeuButton
                variant="primary"
                aria-label={tr("Kirim", "Send")}
                disabled={!input.trim() || busy !== null}
                onClick={() => void send()}
              >
                <Send className="w-4 h-4" />
              </NeuButton>
            </div>
          </GlassPanel>
        </div>
      )}
    </div>
  );
}
