import { existsSync, statSync } from "node:fs";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import nodemailer from "nodemailer";
import type { ConnectionRecord } from "@notulagentic/shared";

export interface EmailConnectionConfig {
  preset?: "gmail" | "outlook" | "yahoo" | "custom";
  email: string;
  imapHost: string;
  imapPort: number;
  smtpHost: string;
  smtpPort: number;
  secretRef?: string;
}

export interface TelegramConnectionConfig {
  botUsername?: string;
  allowedChatIds?: string[];
  secretRef?: string;
}

export interface FolderConnectionConfig {
  path: string;
}

export const EMAIL_PRESETS = {
  gmail: {
    label: "Gmail",
    imapHost: "imap.gmail.com",
    imapPort: 993,
    smtpHost: "smtp.gmail.com",
    smtpPort: 465,
    note: "Gunakan App Password Google (wajib aktifkan Verifikasi 2 Langkah)."
  },
  outlook: {
    label: "Outlook / Microsoft 365",
    imapHost: "outlook.office365.com",
    imapPort: 993,
    smtpHost: "smtp.office365.com",
    smtpPort: 587,
    note: "Gunakan App Password akun Microsoft."
  },
  yahoo: {
    label: "Yahoo Mail",
    imapHost: "imap.mail.yahoo.com",
    imapPort: 993,
    smtpHost: "smtp.mail.yahoo.com",
    smtpPort: 465,
    note: "Buat App Password di pengaturan keamanan akun Yahoo."
  },
  custom: {
    label: "Lainnya (IMAP/SMTP)",
    imapHost: "",
    imapPort: 993,
    smtpHost: "",
    smtpPort: 587,
    note: "Masukkan host dan port IMAP/SMTP penyedia email Anda."
  }
} as const;

export interface FetchedEmailItem {
  key: string;
  messageId: string;
  subject: string;
  from: string;
  date: string;
  text: string;
  attachments: Array<{
    fileName: string;
    contentType: string;
    size: number;
    content: Buffer;
  }>;
}

export async function testConnection(
  conn: ConnectionRecord,
  resolveSecret: (ref?: string) => string | undefined,
  telegramApiBase = "https://api.telegram.org"
): Promise<{ ok: boolean; detail: string; extra?: Record<string, unknown> }> {
  if (conn.kind === "folder") {
    const cfg = conn.config as unknown as FolderConnectionConfig;
    if (!cfg.path || !existsSync(cfg.path) || !statSync(cfg.path).isDirectory()) {
      return { ok: false, detail: `Folder tidak ditemukan: ${cfg.path ?? "(kosong)"}` };
    }
    return { ok: true, detail: `Folder dapat diakses: ${cfg.path}` };
  }

  if (conn.kind === "telegram") {
    const cfg = conn.config as unknown as TelegramConnectionConfig;
    const token = resolveSecret(cfg.secretRef ?? `conn-${conn.id}`);
    if (!token) {
      return { ok: false, detail: "Token bot Telegram belum disimpan." };
    }
    const res = await fetch(`${telegramApiBase.replace(/\/$/, "")}/bot${token}/getMe`);
    const body = (await res.json()) as {
      ok?: boolean;
      result?: { username?: string; first_name?: string };
      description?: string;
    };
    if (!res.ok || !body.ok) {
      return { ok: false, detail: body.description ?? `Telegram HTTP ${res.status}` };
    }
    return {
      ok: true,
      detail: `Bot terhubung: @${body.result?.username ?? body.result?.first_name ?? "bot"}`,
      extra: { botUsername: body.result?.username }
    };
  }

  const cfg = conn.config as unknown as EmailConnectionConfig;
  const password = resolveSecret(cfg.secretRef ?? `conn-${conn.id}`);
  if (!cfg.email || !cfg.imapHost || !password) {
    return { ok: false, detail: "Konfigurasi IMAP/SMTP atau password aplikasi belum lengkap." };
  }

  const imap = new ImapFlow({
    host: cfg.imapHost,
    port: cfg.imapPort || 993,
    secure: (cfg.imapPort || 993) === 993,
    auth: { user: cfg.email, pass: password },
    logger: false
  });
  await imap.connect();
  const mailboxes = await imap.list();
  await imap.logout();

  if (cfg.smtpHost) {
    const transporter = nodemailer.createTransport({
      host: cfg.smtpHost,
      port: cfg.smtpPort || 465,
      secure: (cfg.smtpPort || 465) === 465,
      auth: { user: cfg.email, pass: password }
    });
    await transporter.verify();
  }

  return {
    ok: true,
    detail: `IMAP & SMTP terhubung (${mailboxes.length} folder ditemukan).`,
    extra: { mailboxes: mailboxes.map((m) => m.path) }
  };
}

export async function fetchImapEmails(opts: {
  config: EmailConnectionConfig;
  password: string;
  mailbox: string;
  since: Date;
  before: Date;
  maxItems: number;
}): Promise<FetchedEmailItem[]> {
  const imap = new ImapFlow({
    host: opts.config.imapHost,
    port: opts.config.imapPort || 993,
    secure: (opts.config.imapPort || 993) === 993,
    auth: { user: opts.config.email, pass: opts.password },
    logger: false
  });
  await imap.connect();
  const items: FetchedEmailItem[] = [];
  const lock = await imap.getMailboxLock(opts.mailbox || "INBOX");
  try {
    const uids = await imap.search({ since: opts.since }, { uid: true });
    const slice = Array.isArray(uids) ? uids.slice(-opts.maxItems) : [];
    for (const uid of slice) {
      const msg = await imap.fetchOne(String(uid), { source: true }, { uid: true });
      if (!msg || typeof msg === "boolean" || !msg.source) continue;
      const parsed = await simpleParser(msg.source);
      const date = parsed.date ?? new Date();
      if (date.getTime() < opts.since.getTime() || date.getTime() > opts.before.getTime()) {
        continue;
      }
      const messageId = parsed.messageId ?? `uid-${uid}`;
      items.push({
        key: messageId,
        messageId,
        subject: parsed.subject ?? "(Tanpa subjek)",
        from: parsed.from?.text ?? "",
        date: date.toISOString(),
        text: parsed.text ?? "",
        attachments: (parsed.attachments ?? []).map((a) => ({
          fileName: a.filename ?? "attachment.bin",
          contentType: a.contentType,
          size: a.size,
          content: a.content
        }))
      });
    }
  } finally {
    lock.release();
    await imap.logout();
  }
  return items;
}

export async function sendSmtpEmail(opts: {
  config: EmailConnectionConfig;
  password: string;
  to: string[];
  subject: string;
  text: string;
  attachments?: Array<{ filename: string; content: Buffer }>;
}): Promise<{ messageId: string }> {
  const transporter = nodemailer.createTransport({
    host: opts.config.smtpHost,
    port: opts.config.smtpPort || 465,
    secure: (opts.config.smtpPort || 465) === 465,
    auth: { user: opts.config.email, pass: opts.password }
  });
  const info = await transporter.sendMail({
    from: opts.config.email,
    to: opts.to.join(", "),
    subject: opts.subject,
    text: opts.text,
    attachments: opts.attachments
  });
  return { messageId: info.messageId };
}

export async function sendTelegramMessage(opts: {
  token: string;
  chatId: string;
  text: string;
  telegramApiBase?: string;
}): Promise<{ messageIds: number[] }> {
  const base = (opts.telegramApiBase ?? "https://api.telegram.org").replace(/\/$/, "");
  const chunks: string[] = [];
  const maxLen = 3900;
  for (let i = 0; i < opts.text.length; i += maxLen) {
    chunks.push(opts.text.slice(i, i + maxLen));
  }
  if (chunks.length === 0) chunks.push("(Kosong)");

  const messageIds: number[] = [];
  for (const chunk of chunks) {
    const res = await fetch(`${base}/bot${opts.token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: opts.chatId,
        text: chunk
      })
    });
    const body = (await res.json()) as {
      ok?: boolean;
      result?: { message_id?: number };
      description?: string;
    };
    if (!res.ok || !body.ok) {
      throw new Error(body.description ?? `Telegram sendMessage failed (${res.status})`);
    }
    if (body.result?.message_id) messageIds.push(body.result.message_id);
  }
  return { messageIds };
}

export async function discoverTelegramChats(
  token: string,
  telegramApiBase = "https://api.telegram.org"
): Promise<Array<{ chatId: string; title: string; type: string }>> {
  const base = telegramApiBase.replace(/\/$/, "");
  const res = await fetch(`${base}/bot${token}/getUpdates?limit=50`);
  if (!res.ok) return [];
  const body = (await res.json()) as {
    ok?: boolean;
    result?: Array<{
      message?: {
        chat?: { id?: number; title?: string; username?: string; first_name?: string; type?: string };
      };
    }>;
  };
  const seen = new Map<string, { chatId: string; title: string; type: string }>();
  for (const upd of body.result ?? []) {
    const chat = upd.message?.chat;
    if (!chat?.id) continue;
    const chatId = String(chat.id);
    if (!seen.has(chatId)) {
      seen.set(chatId, {
        chatId,
        title: chat.title ?? chat.username ?? chat.first_name ?? chatId,
        type: chat.type ?? "unknown"
      });
    }
  }
  return [...seen.values()];
}
