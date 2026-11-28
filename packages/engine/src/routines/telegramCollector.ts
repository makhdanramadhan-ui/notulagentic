import type { RoutineStore } from "../store/routineStore.js";
import type { TelegramConnectionConfig } from "./connections.js";

interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    date: number;
    text?: string;
    caption?: string;
    chat?: { id: number; title?: string };
    from?: { first_name?: string; last_name?: string; username?: string };
  };
}

export class TelegramCollector {
  private readonly offsets = new Map<string, number>();
  private timer: NodeJS.Timeout | null = null;
  private polling = false;

  constructor(
    private readonly store: RoutineStore,
    private readonly resolveSecret: (ref?: string) => string | undefined,
    private readonly apiBase = "https://api.telegram.org"
  ) {}

  start(intervalMs = 15_000): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.pollOnce();
    }, intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async pollOnce(): Promise<number> {
    if (this.polling) return 0;
    this.polling = true;
    let storedCount = 0;
    try {
      const conns = this.store
        .listConnections()
        .filter((c) => c.kind === "telegram" && c.status === "ok");
      for (const conn of conns) {
        const cfg = conn.config as unknown as TelegramConnectionConfig;
        const token = this.resolveSecret(cfg.secretRef ?? `conn-${conn.id}`);
        if (!token) continue;
        const allowed = new Set((cfg.allowedChatIds ?? []).map(String));
        const offset = this.offsets.get(conn.id);
        const qs = new URLSearchParams({ limit: "100", timeout: "0" });
        if (offset !== undefined) qs.set("offset", String(offset));

        const res = await fetch(`${this.apiBase.replace(/\/$/, "")}/bot${token}/getUpdates?${qs.toString()}`);
        if (!res.ok) continue;
        const body = (await res.json()) as { ok?: boolean; result?: TelegramUpdate[] };
        if (!body.ok || !Array.isArray(body.result)) continue;

        for (const upd of body.result) {
          this.offsets.set(conn.id, upd.update_id + 1);
          const msg = upd.message;
          if (!msg?.chat?.id) continue;
          const chatId = String(msg.chat.id);
          if (allowed.size > 0 && !allowed.has(chatId)) continue;
          const text = (msg.text ?? msg.caption ?? "").trim();
          if (!text) continue;
          const sender =
            [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ") ||
            msg.from?.username ||
            "Anggota";
          this.store.storeTelegramMessage({
            connectionId: conn.id,
            chatId,
            messageId: String(msg.message_id),
            sender,
            text,
            sentAt: new Date(msg.date * 1000).toISOString()
          });
          storedCount += 1;
        }
      }
      this.store.pruneOldData();
    } catch {
      // Never crash the engine on transient Telegram polling errors.
    } finally {
      this.polling = false;
    }
    return storedCount;
  }
}
