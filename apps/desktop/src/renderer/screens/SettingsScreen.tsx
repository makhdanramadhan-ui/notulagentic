import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  FolderOpen,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Trash2,
  Wand2
} from "lucide-react";
import type { ConnectionRecord, VerifiedRecipient } from "@notulagentic/shared";
import { useText } from "../i18n/useText";
import { useUiStore } from "../store/uiStore";
import type { UpdateState } from "../vite-env";
import { GlassPanel, NeuButton, NeuSegmented, NeuToggle } from "../components/ui/Primitives";

export function SettingsScreen({ onOpenWelcome }: { onOpenWelcome: () => void }) {
  const {
    lang,
    reducedTransparency,
    reducedMotion,
    setLang,
    setReducedTransparency,
    setReducedMotion,
    pushToast
  } = useUiStore();
  const tr = useText();

  const [tab, setTab] = useState<"appearance" | "connections" | "privacy" | "about">("appearance");
  const [connections, setConnections] = useState<ConnectionRecord[]>([]);
  const [verifiedRecipients, setVerifiedRecipients] = useState<VerifiedRecipient[]>([]);
  const [openAtLogin, setOpenAtLogin] = useState(false);

  const [connKind, setConnKind] = useState<"email" | "telegram" | "folder">("folder");
  const [connLabel, setConnLabel] = useState("Folder Laporan");
  const [connFolderPath, setConnFolderPath] = useState("");
  const [connEmail, setConnEmail] = useState("");
  const [connImapHost, setConnImapHost] = useState("imap.gmail.com");
  const [connImapPort, setConnImapPort] = useState(993);
  const [connSmtpHost, setConnSmtpHost] = useState("smtp.gmail.com");
  const [connSmtpPort, setConnSmtpPort] = useState(465);
  const [connSecret, setConnSecret] = useState("");
  const [discoveredChats, setDiscoveredChats] = useState<Array<{ chatId: string; title: string; type: string }>>([]);
  const [updateState, setUpdateState] = useState<UpdateState | null>(null);

  const load = useCallback(async () => {
    const [upd, connRes, loginOn] = await Promise.all([
      window.notulagentic.getUpdateState(),
      window.notulagentic.listConnections(),
      window.notulagentic.getLoginItem()
    ]);
    setUpdateState(upd);
    setConnections(connRes.connections);
    setVerifiedRecipients(connRes.verifiedRecipients);
    setOpenAtLogin(loginOn);
  }, []);

  useEffect(() => {
    void load();
    return window.notulagentic.onUpdateState(setUpdateState);
  }, [load]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[22px] font-bold m-0">{tr("Pengaturan", "Settings")}</h1>
        <NeuButton onClick={onOpenWelcome}>
          <Wand2 className="w-4 h-4" /> {tr("Buka panduan awal", "Open welcome guide")}
        </NeuButton>
      </div>

      <NeuSegmented
        ariaLabel={tr("Bagian pengaturan", "Settings sections")}
        value={tab}
        onChange={setTab}
        options={[
          { value: "appearance", label: tr("Tampilan", "Appearance") },
          { value: "connections", label: tr("Koneksi", "Connections") },
          { value: "privacy", label: tr("Privasi", "Privacy") },
          { value: "about", label: tr("Tentang", "About") }
        ]}
      />

      {tab === "connections" ? (
        <div className="flex flex-col gap-5">
          <GlassPanel className="p-5 flex flex-col gap-3">
            <h2 className="text-[16px] font-semibold m-0">
              {tr("Tambah koneksi Automation", "Add an Automation connection")}
            </h2>
            <NeuSegmented
              ariaLabel={tr("Jenis koneksi", "Connection type")}
              value={connKind}
              onChange={(k) => {
                setConnKind(k);
                setConnLabel(
                  k === "folder"
                    ? tr("Folder Laporan", "Reports folder")
                    : k === "email"
                      ? tr("Gmail Utama", "Main Gmail")
                      : tr("Bot Telegram", "Telegram bot")
                );
              }}
              options={[
                { value: "folder", label: tr("Folder lokal", "Local folder") },
                { value: "email", label: "Email (IMAP/SMTP)" },
                { value: "telegram", label: tr("Bot Telegram", "Telegram bot") }
              ]}
            />

            <label className="flex flex-col gap-1 text-[13px]">
              {tr("Label koneksi", "Connection label")}
              <input
                value={connLabel}
                onChange={(e) => setConnLabel(e.target.value)}
                className="neu-inset px-3 py-2 min-h-[40px]"
              />
            </label>

            {connKind === "folder" ? (
              <div className="flex gap-2">
                <input
                  value={connFolderPath}
                  onChange={(e) => setConnFolderPath(e.target.value)}
                  placeholder={tr(
                    "Pilih folder lokal yang diizinkan...",
                    "Choose an allowed local folder..."
                  )}
                  className="neu-inset px-3 py-2 min-h-[40px] flex-1 font-mono-num text-[13px]"
                />
                <NeuButton
                  onClick={async () => {
                    const picked = await window.notulagentic.openFolderDialog();
                    if (picked) setConnFolderPath(picked);
                  }}
                >
                  <FolderOpen className="w-4 h-4" /> {tr("Pilih folder", "Choose folder")}
                </NeuButton>
              </div>
            ) : null}

            {connKind === "email" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[13px]">
                <label className="flex flex-col gap-1">
                  {tr("Alamat email", "Email address")}
                  <input
                    value={connEmail}
                    onChange={(e) => setConnEmail(e.target.value)}
                    placeholder={tr("kamu@gmail.com", "you@gmail.com")}
                    className="neu-inset px-3 py-2 min-h-[40px]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  {tr("App Password (disimpan terenkripsi)", "App password (stored encrypted)")}
                  <input
                    type="password"
                    value={connSecret}
                    onChange={(e) => setConnSecret(e.target.value)}
                    placeholder="xxxx xxxx xxxx xxxx"
                    className="neu-inset px-3 py-2 min-h-[40px] font-mono-num"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  IMAP Host
                  <input
                    value={connImapHost}
                    onChange={(e) => setConnImapHost(e.target.value)}
                    className="neu-inset px-3 py-2 min-h-[40px] font-mono-num"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  SMTP Host
                  <input
                    value={connSmtpHost}
                    onChange={(e) => setConnSmtpHost(e.target.value)}
                    className="neu-inset px-3 py-2 min-h-[40px] font-mono-num"
                  />
                </label>
              </div>
            ) : null}

            {connKind === "telegram" ? (
              <div className="flex flex-col gap-2 text-[13px]">
                <p className="m-0 text-[12px]" style={{ color: "var(--text-2)" }}>
                  {tr("Buat bot lewat", "Create a bot with")} <strong>@BotFather</strong>
                  {tr(", masukkan ke grup, matikan ", ", add it to the group, disable ")}
                  <code>/setprivacy</code>
                  {tr(
                    " (atau jadikan admin), lalu keluarkan & masukkan ulang bot ke grup agar dapat membaca pesan.",
                    " (or make it an admin), then remove and re-add the bot so it can read messages."
                  )}
                </p>
                <label className="flex flex-col gap-1">
                  {tr("Token bot Telegram", "Telegram bot token")}
                  <input
                    type="password"
                    value={connSecret}
                    onChange={(e) => setConnSecret(e.target.value)}
                    placeholder="123456:ABC-DEF..."
                    className="neu-inset px-3 py-2 min-h-[40px] font-mono-num"
                  />
                </label>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <NeuButton
                variant="primary"
                onClick={async () => {
                  try {
                    const config =
                      connKind === "folder"
                        ? { path: connFolderPath.trim() }
                        : connKind === "email"
                          ? {
                              email: connEmail.trim(),
                              imapHost: connImapHost.trim(),
                              imapPort: connImapPort,
                              smtpHost: connSmtpHost.trim(),
                              smtpPort: connSmtpPort
                            }
                          : { allowedChatIds: [] };
                    const saved = await window.notulagentic.saveConnection({
                      kind: connKind,
                      label: connLabel.trim() || connKind,
                      config,
                      secret: connSecret.trim() || undefined
                    });
                    setConnSecret("");
                    pushToast(
                      "success",
                      tr(
                        `Koneksi "${saved.label}" tersimpan.`,
                        `Connection "${saved.label}" saved.`
                      )
                    );
                    await load();
                  } catch (err) {
                    pushToast("error", err instanceof Error ? err.message : String(err));
                  }
                }}
              >
                <Plus className="w-4 h-4" /> {tr("Simpan koneksi", "Save connection")}
              </NeuButton>
              {connKind === "email" ? (
                <>
                  <NeuButton
                    onClick={() => {
                      setConnImapHost("imap.gmail.com");
                      setConnImapPort(993);
                      setConnSmtpHost("smtp.gmail.com");
                      setConnSmtpPort(465);
                    }}
                  >
                    {tr("Preset Gmail", "Gmail preset")}
                  </NeuButton>
                  <NeuButton
                    onClick={() => {
                      setConnImapHost("outlook.office365.com");
                      setConnImapPort(993);
                      setConnSmtpHost("smtp.office365.com");
                      setConnSmtpPort(587);
                    }}
                  >
                    {tr("Preset Outlook", "Outlook preset")}
                  </NeuButton>
                </>
              ) : null}
            </div>
          </GlassPanel>

          <GlassPanel className="p-5 flex flex-col gap-3">
            <h2 className="text-[16px] font-semibold m-0">
              {tr(
                `Koneksi tersimpan (${connections.length})`,
                `Saved connections (${connections.length})`
              )}
            </h2>
            {connections.length === 0 ? (
              <p className="text-[13px] m-0" style={{ color: "var(--text-3)" }}>
                {tr("Belum ada koneksi tersimpan.", "No saved connections yet.")}
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {connections.map((c) => (
                  <div
                    key={c.id}
                    className="p-3.5 rounded-[14px] border flex flex-wrap items-center justify-between gap-3"
                    style={{ background: "var(--bg)", borderColor: "var(--border)" }}
                  >
                    <div className="flex items-center gap-2.5">
                      {c.kind === "email" ? (
                        <Mail className="w-4 h-4" />
                      ) : c.kind === "telegram" ? (
                        <MessageSquare className="w-4 h-4" />
                      ) : (
                        <FolderOpen className="w-4 h-4" />
                      )}
                      <div>
                        <div className="font-semibold text-[13px]">
                          {c.label}{" "}
                          <span className="text-[11px] font-mono-num opacity-70">[{c.status}]</span>
                        </div>
                        <div className="text-[12px] font-mono-num" style={{ color: "var(--text-3)" }}>
                          {c.id}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <NeuButton
                        onClick={async () => {
                          const r = await window.notulagentic.testConnection(c.id);
                          pushToast(r.ok ? "success" : "error", r.detail);
                          await load();
                        }}
                      >
                        <CheckCircle2 className="w-4 h-4" /> {tr("Tes", "Test")}
                      </NeuButton>
                      {c.kind === "telegram" ? (
                        <NeuButton
                          onClick={async () => {
                            const r = await window.notulagentic.discoverTelegramChats(c.id);
                            setDiscoveredChats(r.chats);
                            pushToast(
                              "info",
                              tr(
                                `Ditemukan ${r.chats.length} chat Telegram.`,
                                `Found ${r.chats.length} Telegram chats.`
                              )
                            );
                          }}
                        >
                          {tr("Deteksi grup", "Detect groups")}
                        </NeuButton>
                      ) : null}
                      <NeuButton
                        aria-label={tr(`Hapus ${c.label}`, `Delete ${c.label}`)}
                        onClick={async () => {
                          await window.notulagentic.deleteConnection(c.id);
                          await load();
                        }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </NeuButton>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {discoveredChats.length > 0 ? (
              <div className="flex flex-col gap-2 pt-2">
                <div className="text-[13px] font-semibold">
                  {tr("Chat Telegram terdeteksi:", "Detected Telegram chats:")}
                </div>
                {discoveredChats.map((ch) => (
                  <div
                    key={ch.chatId}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-[12px] text-[12px]"
                    style={{ background: "var(--bg)" }}
                  >
                    <span>
                      {ch.title} ({ch.chatId})
                    </span>
                    <NeuButton
                      onClick={async () => {
                        const tgConn = connections.find((c) => c.kind === "telegram");
                        if (!tgConn) return;
                        await window.notulagentic.addTelegramRecipient({
                          connectionId: tgConn.id,
                          chatId: ch.chatId,
                          displayName: ch.title
                        });
                        pushToast(
                          "success",
                          tr(`Chat ${ch.title} diverifikasi.`, `Chat ${ch.title} verified.`)
                        );
                        await load();
                      }}
                    >
                      {tr("Verifikasi chat", "Verify chat")}
                    </NeuButton>
                  </div>
                ))}
              </div>
            ) : null}

            {verifiedRecipients.length > 0 ? (
              <div className="text-[12px] pt-2" style={{ color: "var(--text-3)" }}>
                {tr("Penerima terverifikasi", "Verified recipients")}:{" "}
                {verifiedRecipients.map((r) => `${r.displayName} (${r.address})`).join(", ")}
              </div>
            ) : null}
          </GlassPanel>

          <GlassPanel className="p-5 max-w-lg">
            <NeuToggle
              label={tr(
                "Jalankan NotulAgentic otomatis saat login",
                "Start NotulAgentic automatically at login"
              )}
              checked={openAtLogin}
              onChange={(val) => {
                void window.notulagentic.setLoginItem(val).then((next) => {
                  setOpenAtLogin(next);
                  pushToast(
                    "info",
                    next
                      ? tr("Aktif saat login.", "Starts at login.")
                      : tr("Nonaktif saat login.", "Does not start at login.")
                  );
                });
              }}
            />
          </GlassPanel>
        </div>
      ) : null}

      {tab === "privacy" ? (
        <GlassPanel className="p-5 flex flex-col gap-3 text-[14px]">
          <h2 className="text-[16px] font-semibold m-0">
            {tr("Privasi & telemetri", "Privacy & telemetry")}
          </h2>
          <p className="m-0">
            {tr("Telemetri", "Telemetry")}:{" "}
            <strong>{tr("Mati permanen", "Permanently off")}</strong>.{" "}
            {tr(
              "Tidak ada data yang keluar dari laptop pada mode Tanpa LLM maupun LLM lokal.",
              "No data leaves the laptop in Without LLM mode or with a local LLM."
            )}
          </p>
          <p className="m-0" style={{ color: "var(--text-2)" }}>
            {tr(
              "Pada mode LLM cloud, hanya teks terproses (atau ringkasan statistik untuk file XLSX/CSV) dan pesan chat yang dikirim ke provider yang Anda pilih. API key dienkripsi lewat OS safeStorage dan tidak pernah masuk ke n8n.",
              "With a cloud LLM, only processed text (or computed statistics for XLSX/CSV files) and chat messages are sent to the provider you chose. API keys are encrypted with OS safeStorage and never reach n8n."
            )}
          </p>
        </GlassPanel>
      ) : null}

      {tab === "appearance" ? (
        <GlassPanel className="p-5 flex flex-col gap-4 max-w-lg">
          <div className="flex items-center justify-between">
            <span className="font-medium">{tr("Bahasa", "Language")}</span>
            <NeuSegmented
              ariaLabel={tr("Bahasa", "Language")}
              value={lang}
              onChange={setLang}
              options={[
                { value: "id", label: "Indonesia" },
                { value: "en", label: "English" }
              ]}
            />
          </div>
          <NeuToggle
            label={tr("Kurangi transparansi", "Reduce transparency")}
            checked={reducedTransparency}
            onChange={setReducedTransparency}
          />
          <NeuToggle
            label={tr("Kurangi animasi", "Reduce motion")}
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
                    ? tr(
                        "Memeriksa pembaruan di GitHub Releases...",
                        "Checking GitHub Releases for updates..."
                      )
                    : updateState?.status === "available"
                      ? tr(
                          `Versi baru v${updateState.latestVersion} tersedia.`,
                          `New version v${updateState.latestVersion} available.`
                        )
                      : updateState?.status === "downloading"
                        ? tr(
                            `Mengunduh v${updateState.latestVersion}... ${updateState.progress ?? 0}%`,
                            `Downloading v${updateState.latestVersion}... ${updateState.progress ?? 0}%`
                          )
                        : updateState?.status === "downloaded"
                          ? tr(
                              `v${updateState.latestVersion} siap dipasang.`,
                              `v${updateState.latestVersion} is ready to install.`
                            )
                          : updateState?.status === "not-available"
                            ? tr(
                                "Aplikasi sudah menggunakan versi terbaru.",
                                "You are on the latest version."
                              )
                            : updateState?.status === "error"
                              ? tr(
                                  `Gagal memeriksa pembaruan: ${updateState.error}`,
                                  `Update check failed: ${updateState.error}`
                                )
                              : tr(
                                  "Pembaruan otomatis memeriksa GitHub Releases saat aplikasi dibuka.",
                                  "Updates are checked on GitHub Releases when the app opens."
                                )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {updateState?.status === "available" ? (
                  <NeuButton
                    variant="primary"
                    onClick={() => void window.notulagentic.downloadUpdate()}
                  >
                    <Download className="w-4 h-4" /> {tr("Unduh update", "Download update")}
                  </NeuButton>
                ) : updateState?.status === "downloaded" ? (
                  <NeuButton
                    variant="primary"
                    onClick={() => void window.notulagentic.installUpdate()}
                  >
                    <RefreshCw className="w-4 h-4" /> {tr("Restart & pasang", "Restart & install")}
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
                    {tr("Cek pembaruan", "Check for updates")}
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
            <h2 className="text-[16px] font-semibold m-0">{tr("Lisensi", "License")}</h2>
            <p className="m-0">
              {tr(
                "Kode sumber NotulAgentic berlisensi",
                "NotulAgentic source code is licensed under"
              )}{" "}
              <strong>MIT</strong>.
            </p>
            <p className="m-0" style={{ color: "var(--text-2)" }}>
              {tr(
                "Komponen n8n (v2.49.8) dibawa tanpa modifikasi di bawah n8n Sustainable Use License v1.0. Lihat berkas THIRD_PARTY_NOTICES.md di repositori.",
                "The n8n component (v2.49.8) ships unmodified under the n8n Sustainable Use License v1.0. See THIRD_PARTY_NOTICES.md in the repository."
              )}
            </p>
          </GlassPanel>
        </div>
      ) : null}
    </div>
  );
}
