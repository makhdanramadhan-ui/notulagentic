import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import electron from "electron";
import type {
  ChatSession,
  CliAgent,
  CliAgentStatus,
  ChatSessionDetail,
  CreateJobRequest,
  JobEvent,
  JobRecord,
  ModelAssignments,
  ProviderModel,
  ProviderProfile,
  Result,
  RuntimeStatus,
  Skill
} from "@notulagentic/shared";
import {
  resolveSupervisorPaths,
  RuntimeSupervisor,
  type OwnerCredentials
} from "./supervisor.js";
import { AppUpdater, type UpdateState } from "./updater.js";
import { installDataLayout, migrateLegacyData } from "./dataDir.js";
import { openLoginTerminal } from "./cliLogin.js";

const {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  powerSaveBlocker,
  safeStorage,
  session,
  shell,
  Tray
} = electron;

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(currentDir, "..", "..");
const repoRoot = path.resolve(desktopDir, "..", "..");

if (process.env.NA_USER_DATA_DIR) {
  app.setPath("userData", process.env.NA_USER_DATA_DIR);
} else if (app.isPackaged && process.platform === "win32") {
  const layout = installDataLayout(app.getPath("exe"));
  migrateLegacyData(app.getPath("userData"), layout.root);
  app.setPath("userData", layout.root);
  mkdirSync(layout.temp, { recursive: true });
  process.env.TEMP = layout.temp;
  process.env.TMP = layout.temp;
  app.setAppLogsPath(layout.logs);
  app.setPath("crashDumps", layout.crashDumps);
}

interface StoredRuntimeSecrets {
  webhookSecret: string;
  owner: OwnerCredentials;
}

type ProviderKeyMap = Record<string, string>;

let mainWindow: InstanceType<typeof BrowserWindow> | null = null;
let tray: InstanceType<typeof Tray> | null = null;
let supervisor: RuntimeSupervisor | null = null;
let updater: AppUpdater | null = null;
let shuttingDown = false;
let forceQuit = false;
let askedTrayOnClose = false;
let keepInTray = true;
const BACKGROUND_ARG = "--background";
const testRun = process.env.NA_ELECTRON_SMOKE === "1" || process.env.NA_M2_E2E === "1";
const gotSingleInstanceLock = testRun || app.requestSingleInstanceLock();
const TITLE_BAR_HEIGHT = 40;
const TITLE_BAR_COLORS = {
  light: { color: "#e9eef6", symbolColor: "#0f172a" },
  dark: { color: "#141821", symbolColor: "#f1f5f9" }
} as const;
type TitleBarTheme = keyof typeof TITLE_BAR_COLORS;
let titleBarTheme: TitleBarTheme = "light";

function titleBarOverlay(): Electron.TitleBarOverlayOptions {
  return { ...TITLE_BAR_COLORS[titleBarTheme], height: TITLE_BAR_HEIGHT };
}
const activeSseControllers = new Map<string, AbortController>();

function broadcastUpdateState(state: UpdateState): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("updater:state", state);
  }
}

function getUpdater(): AppUpdater {
  if (!updater) {
    updater = new AppUpdater({
      currentVersion: app.getVersion(),
      onStateChange: broadcastUpdateState
    });
  }
  return updater;
}

function loadProviderKeys(userDataDir: string): ProviderKeyMap {
  const filePath = path.join(userDataDir, "provider-keys.bin");
  if (!existsSync(filePath) || !safeStorage.isEncryptionAvailable()) return {};
  try {
    return JSON.parse(safeStorage.decryptString(readFileSync(filePath))) as ProviderKeyMap;
  } catch {
    return {};
  }
}

function saveProviderKeys(userDataDir: string, map: ProviderKeyMap): void {
  mkdirSync(userDataDir, { recursive: true });
  const filePath = path.join(userDataDir, "provider-keys.bin");
  if (safeStorage.isEncryptionAvailable()) {
    writeFileSync(filePath, safeStorage.encryptString(JSON.stringify(map)));
  }
}

async function syncProviderKeysToEngine(userDataDir: string): Promise<void> {
  const keys = loadProviderKeys(userDataDir);
  for (const [ref, apiKey] of Object.entries(keys)) {
    await engineJson("/internal/keys", {
      method: "POST",
      body: JSON.stringify({ ref, apiKey })
    });
  }
}

function loadOrCreateSecrets(userDataDir: string): StoredRuntimeSecrets {
  mkdirSync(userDataDir, { recursive: true });
  const filePath = path.join(userDataDir, "runtime-secrets.bin");
  if (existsSync(filePath) && safeStorage.isEncryptionAvailable()) {
    try {
      const decrypted = safeStorage.decryptString(readFileSync(filePath));
      return JSON.parse(decrypted) as StoredRuntimeSecrets;
    } catch {
      // Regenerate if unreadable.
    }
  }
  const secrets: StoredRuntimeSecrets = {
    webhookSecret: randomBytes(32).toString("hex"),
    owner: {
      email: "local@notulagentic.local",
      password: `Na!${randomBytes(12).toString("hex")}A1`
    }
  };
  if (safeStorage.isEncryptionAvailable()) {
    writeFileSync(filePath, safeStorage.encryptString(JSON.stringify(secrets)));
  }
  return secrets;
}

function broadcastStatus(status: RuntimeStatus): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("runtime:status", status);
  }
}

async function engineFetch(endpoint: string, init: RequestInit = {}): Promise<Response> {
  const conn = supervisor?.getEngineConnection();
  if (!conn) throw new Error("Engine belum siap.");
  const headers = new Headers(init.headers);
  headers.set("x-na-token", conn.token);
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  return fetch(`${conn.url}${endpoint}`, { ...init, headers });
}

async function engineJson<T>(endpoint: string, init: RequestInit = {}): Promise<T> {
  const res = await engineFetch(endpoint, init);
  const text = await res.text();
  if (!res.ok) {
    let msg = text;
    try {
      const parsed = JSON.parse(text) as { error?: string; message?: string };
      if (parsed.message || parsed.error) msg = parsed.message || parsed.error || msg;
    } catch {
      // keep raw text
    }
    throw new Error(msg || `HTTP ${res.status}`);
  }
  return JSON.parse(text) as T;
}

async function startRuntime(): Promise<RuntimeStatus> {
  if (supervisor) {
    await supervisor.stop();
  }
  const userDataDir = app.getPath("userData");
  const secrets = loadOrCreateSecrets(userDataDir);
  const paths = resolveSupervisorPaths({
    isPackaged: app.isPackaged,
    repoRoot,
    resourcesPath: process.resourcesPath,
    userDataDir
  });
  let keysSynced = false;
  supervisor = new RuntimeSupervisor({
    paths,
    webhookSecret: secrets.webhookSecret,
    ownerCredentials: secrets.owner,
    onStatus: (next) => {
      if (next.engine === "ready" && !keysSynced) {
        keysSynced = true;
        void syncProviderKeysToEngine(userDataDir).catch((err: unknown) => {
          keysSynced = false;
          console.error("[keys] sync failed", err);
        });
      }
      broadcastStatus(next);
    },
    onLog: (source, line) => {
      if (line) console.log(`[${source}] ${line}`);
    }
  });
  return supervisor.start();
}

function createWindow(): void {
  Menu.setApplicationMenu(null);
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 680,
    autoHideMenuBar: true,
    titleBarStyle: "hidden",
    titleBarOverlay: process.platform === "darwin" ? true : titleBarOverlay(),
    backgroundColor: TITLE_BAR_COLORS[titleBarTheme].color,
    show: process.env.NA_ELECTRON_SMOKE !== "1" && process.env.NA_M2_E2E !== "1",
    title: "NotulAgentic",
    webPreferences: {
      preload: path.join(desktopDir, "dist", "preload", "index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  void mainWindow.loadFile(path.join(desktopDir, "dist", "renderer", "index.html"));

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  mainWindow.on("close", (event) => {
    if (forceQuit || shuttingDown || process.env.NA_ELECTRON_SMOKE === "1" || process.env.NA_M2_E2E === "1") {
      return;
    }
    if (!supervisor?.getEngineConnection()) return;
    event.preventDefault();
    void (async () => {
      try {
        const res = await engineJson<{ ok: true; routines: Array<{ status: string }> }>("/routines");
        const activeCount = res.routines.filter((r) => r.status === "active").length;
        if (activeCount === 0) {
          forceQuit = true;
          app.quit();
          return;
        }
        if (!askedTrayOnClose) {
          askedTrayOnClose = true;
          const choice = await dialog.showMessageBox(mainWindow!, {
            type: "question",
            buttons: ["Jalan di background", "Keluar (henti sementara)"],
            defaultId: 0,
            title: "NotulAgentic",
            message: "Tetap jalan di background agar routine berjalan?",
            detail: `Ada ${activeCount} routine aktif. Jendela ditutup supaya hemat RAM, tapi jadwal tetap jalan. Buka lagi lewat ikon NotulAgentic di system tray.`
          });
          keepInTray = choice.response === 0;
        }
        if (keepInTray) {
          ensureTray();
          mainWindow?.destroy();
        } else {
          forceQuit = true;
          app.quit();
        }
      } catch {
        forceQuit = true;
        app.quit();
      }
    })();
  });
}

function showMainWindow(): void {
  if (!mainWindow) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function isOpenAtLogin(): boolean {
  return app.getLoginItemSettings({ args: [BACKGROUND_ARG] }).openAtLogin;
}

function setOpenAtLogin(enabled: boolean): boolean {
  app.setLoginItemSettings({ openAtLogin: enabled, args: [BACKGROUND_ARG] });
  void refreshTrayMenu();
  return isOpenAtLogin();
}

function ensureTray(): void {
  if (tray || testRun) return;
  const iconDir = app.isPackaged ? process.resourcesPath : path.join(repoRoot, "resources");
  tray = new Tray(nativeImage.createFromPath(path.join(iconDir, "tray.png")));
  tray.setToolTip("NotulAgentic — Penjadwal aktif");
  tray.on("double-click", showMainWindow);
  void refreshTrayMenu();
}

async function refreshTrayMenu(): Promise<void> {
  if (!tray) return;
  let activeCount = 0;
  let nextLabel = "Tidak ada jadwal aktif";
  try {
    if (supervisor?.getEngineConnection()) {
      const res = await engineJson<{
        ok: true;
        routines: Array<{ name: string; status: string; nextRunAt?: string | null }>;
      }>("/routines");
      const actives = res.routines.filter((r) => r.status === "active");
      activeCount = actives.length;
      const withNext = actives
        .filter((r) => r.nextRunAt)
        .sort((a, b) => String(a.nextRunAt).localeCompare(String(b.nextRunAt)))[0];
      if (withNext?.nextRunAt) {
        const hhmm = new Date(withNext.nextRunAt).toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit"
        });
        nextLabel = `Berikutnya: ${withNext.name} (${hhmm})`;
      }
    }
  } catch {
    // ignore while starting
  }

  const menu = Menu.buildFromTemplate([
    { label: activeCount > 0 ? `Penjadwal aktif (${activeCount} routine)` : "Penjadwal siaga", enabled: false },
    { label: nextLabel, enabled: false },
    { type: "separator" },
    {
      label: "Buka NotulAgentic",
      click: showMainWindow
    },
    {
      label: "Jalan otomatis di background saat laptop nyala",
      type: "checkbox",
      checked: isOpenAtLogin(),
      click: (item) => {
        setOpenAtLogin(item.checked);
      }
    },
    {
      label: "Jeda semua routine",
      enabled: activeCount > 0,
      click: () => {
        void engineJson("/routines/pause-all", { method: "POST", body: "{}" }).finally(() => {
          void refreshTrayMenu();
        });
      }
    },
    { type: "separator" },
    {
      label: "Keluar",
      click: () => {
        if (activeCount > 0) {
          void dialog
            .showMessageBox({
              type: "warning",
              buttons: ["Batal", "Tetap keluar"],
              defaultId: 0,
              title: "Keluar dari NotulAgentic",
              message: `Ada ${activeCount} routine aktif.`,
              detail: "Jika aplikasi keluar, routine terjadwal tidak akan berjalan sampai dibuka lagi."
            })
            .then((r) => {
              if (r.response === 1) {
                forceQuit = true;
                app.quit();
              }
            });
          return;
        }
        forceQuit = true;
        app.quit();
      }
    }
  ]);
  tray.setContextMenu(menu);
}

ipcMain.handle("runtime:status", () => {
  return (
    supervisor?.getStatus() ?? {
      engine: "pending",
      n8n: "pending",
      workflow: "pending"
    }
  );
});

ipcMain.handle("runtime:retry", async () => {
  return startRuntime();
});

ipcMain.handle("spike:hello", async (_event, message: string) => {
  if (!supervisor) throw new Error("Supervisor is not initialized");
  return supervisor.runHelloSpike(message);
});

ipcMain.handle("dialog:open-file", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openFile"],
    filters: [
      {
        name: "Semua File Didukung",
        extensions: ["pdf", "docx", "pptx", "txt", "md", "xlsx", "csv", "zip", "mp3", "m4a", "wav", "mp4", "webm"]
      }
    ]
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0] ?? null;
});

ipcMain.handle("file:detect", async (_event, filePath: string) => {
  const res = await engineJson<{
    ok: true;
    detected: { inputType: string; format: string; sizeBytes: number };
  }>("/files/detect", {
    method: "POST",
    body: JSON.stringify({ filePath })
  });
  return res.detected;
});

ipcMain.handle("jobs:create", async (_event, payload: CreateJobRequest) => {
  const res = await engineJson<{ ok: true; job: JobRecord }>("/jobs", {
    method: "POST",
    body: JSON.stringify(payload)
  });
  return res.job;
});

ipcMain.handle(
  "jobs:list",
  async (
    _event,
    filter?: { search?: string; inputType?: string; mode?: string; status?: string }
  ) => {
    const params = new URLSearchParams();
    if (filter?.search) params.set("search", filter.search);
    if (filter?.inputType) params.set("inputType", filter.inputType);
    if (filter?.mode) params.set("mode", filter.mode);
    if (filter?.status) params.set("status", filter.status);
    const qs = params.toString();
    const res = await engineJson<{ ok: true; jobs: JobRecord[] }>(`/jobs${qs ? `?${qs}` : ""}`);
    return res.jobs;
  }
);

ipcMain.handle("jobs:get", async (_event, jobId: string) => {
  const res = await engineJson<{ ok: true; job: JobRecord; result: Result | null }>(
    `/jobs/${encodeURIComponent(jobId)}`
  );
  return { job: res.job, result: res.result };
});

ipcMain.handle("jobs:delete", async (_event, jobId: string) => {
  await engineJson<{ ok: true }>(`/jobs/${encodeURIComponent(jobId)}`, { method: "DELETE" });
  return true;
});

ipcMain.handle("jobs:delete-all", async () => {
  const res = await engineJson<{ ok: true; deletedCount: number }>("/jobs", { method: "DELETE" });
  return res.deletedCount;
});

ipcMain.handle("jobs:cancel", async (_event, jobId: string) => {
  const res = await engineJson<{ ok: true; job: JobRecord }>(
    `/jobs/${encodeURIComponent(jobId)}/cancel`,
    { method: "POST" }
  );
  return res.job;
});

ipcMain.handle(
  "jobs:update-task",
  async (
    _event,
    jobId: string,
    taskId: string,
    patch: { what?: string; who?: string; due?: string; done?: boolean }
  ) => {
    const res = await engineJson<{ ok: true; task: unknown }>(
      `/jobs/${encodeURIComponent(jobId)}/tasks/${encodeURIComponent(taskId)}`,
      { method: "PATCH", body: JSON.stringify(patch) }
    );
    return res.task;
  }
);

ipcMain.handle("jobs:export-markdown", async (_event, jobId: string, saveToDisk?: boolean) => {
  const res = await engineFetch(`/jobs/${encodeURIComponent(jobId)}/export?format=md`);
  if (!res.ok) throw new Error(`Gagal ekspor Markdown (${res.status})`);
  const text = await res.text();
  if (!saveToDisk) return { text };
  const save = await dialog.showSaveDialog({
    defaultPath: `notulagentic-${jobId.slice(0, 8)}.md`,
    filters: [{ name: "Markdown", extensions: ["md"] }]
  });
  if (save.canceled || !save.filePath) return { text, savedPath: null };
  writeFileSync(save.filePath, text, "utf8");
  return { text, savedPath: save.filePath };
});

ipcMain.handle("jobs:export-docx", async (_event, jobId: string, targetPath?: string) => {
  const res = await engineFetch(`/jobs/${encodeURIComponent(jobId)}/export?format=docx`);
  if (!res.ok) throw new Error(`Gagal ekspor DOCX (${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  let outPath = targetPath;
  if (!outPath) {
    const save = await dialog.showSaveDialog({
      defaultPath: `notulagentic-${jobId.slice(0, 8)}.docx`,
      filters: [{ name: "Word Document", extensions: ["docx"] }]
    });
    if (save.canceled || !save.filePath) return { savedPath: null };
    outPath = save.filePath;
  }
  writeFileSync(outPath, buf);
  return { savedPath: outPath, sizeBytes: buf.length };
});

ipcMain.handle("clipboard:write", (_event, text: string) => {
  clipboard.writeText(text);
  return true;
});

ipcMain.handle("jobs:subscribe", async (_event, jobId: string) => {
  activeSseControllers.get(jobId)?.abort();
  const controller = new AbortController();
  activeSseControllers.set(jobId, controller);

  void (async () => {
    try {
      const res = await engineFetch(`/jobs/${encodeURIComponent(jobId)}/events`, {
        signal: controller.signal
      });
      if (!res.ok || !res.body) return;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split("\n\n");
        buffer = chunks.pop() ?? "";
        for (const chunk of chunks) {
          const line = chunk
            .split("\n")
            .find((l) => l.startsWith("data:"))
            ?.slice(5)
            .trim();
          if (!line) continue;
          const ev = JSON.parse(line) as JobEvent;
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send("job:event", ev);
          }
        }
      }
    } catch {
      // Aborted or stream closed.
    } finally {
      activeSseControllers.delete(jobId);
    }
  })();

  return true;
});

ipcMain.handle("jobs:unsubscribe", (_event, jobId: string) => {
  activeSseControllers.get(jobId)?.abort();
  activeSseControllers.delete(jobId);
  return true;
});

ipcMain.handle("llm:presets", async () => {
  const res = await engineJson<{ ok: true; presets: unknown[] }>("/llm/presets");
  return res.presets;
});

ipcMain.handle("llm:detect-local", async () => {
  return engineJson<{
    ok: true;
    ollama: { available: boolean; models: string[] };
    lmstudio: { available: boolean; models: string[] };
  }>("/llm/local/detect");
});

ipcMain.handle(
  "llm:list-models",
  async (
    _event,
    payload: {
      baseUrl?: string;
      apiKeyRef?: string;
      apiKey?: string;
      preset?: string;
      profileId?: string;
      cliAgent?: CliAgent;
    }
  ) => {
    const res = await engineJson<{ ok: true; models: ProviderModel[] }>("/llm/models", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    return res.models;
  }
);

ipcMain.handle("cli:status", async (_event, agent: CliAgent) => {
  const res = await engineJson<{ ok: true; status: CliAgentStatus }>(
    `/llm/cli/${encodeURIComponent(agent)}/status`
  );
  return res.status;
});

ipcMain.handle("cli:login", (_event, agent: CliAgent) => {
  openLoginTerminal(agent);
});

ipcMain.handle(
  "llm:test",
  async (_event, payload: { profile: ProviderProfile; apiKey?: string }) => {
    return engineJson<{ ok: true; latencyMs: number; reply: string }>("/llm/test", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }
);

ipcMain.handle("providers:list", async () => {
  const res = await engineJson<{ ok: true; providers: ProviderProfile[] }>("/providers");
  return res.providers;
});

ipcMain.handle(
  "providers:save",
  async (_event, payload: { profile: ProviderProfile; apiKey?: string }) => {
    const userDataDir = app.getPath("userData");
    const profileToSave: ProviderProfile = { ...payload.profile };
    if (payload.apiKey && payload.apiKey.trim()) {
      const ref = profileToSave.apiKeyRef ?? `key-${profileToSave.id}`;
      profileToSave.apiKeyRef = ref;
      const keys = loadProviderKeys(userDataDir);
      keys[ref] = payload.apiKey.trim();
      saveProviderKeys(userDataDir, keys);
      await engineJson("/internal/keys", {
        method: "POST",
        body: JSON.stringify({ ref, apiKey: payload.apiKey.trim() })
      });
    }
    const res = await engineJson<{ ok: true; provider: ProviderProfile }>("/providers", {
      method: "POST",
      body: JSON.stringify(profileToSave)
    });
    return res.provider;
  }
);

ipcMain.handle("providers:delete", async (_event, id: string, apiKeyRef?: string) => {
  const userDataDir = app.getPath("userData");
  if (apiKeyRef) {
    const keys = loadProviderKeys(userDataDir);
    delete keys[apiKeyRef];
    saveProviderKeys(userDataDir, keys);
    await engineJson(`/internal/keys/${encodeURIComponent(apiKeyRef)}`, { method: "DELETE" });
  }
  await engineJson(`/providers/${encodeURIComponent(id)}`, { method: "DELETE" });
  return true;
});

ipcMain.handle("settings:get", async (_event, key: string) => {
  const res = await engineJson<{ ok: true; value: unknown }>(
    `/settings/${encodeURIComponent(key)}`
  );
  return res.value;
});

ipcMain.handle("settings:set", async (_event, key: string, value: unknown) => {
  await engineJson(`/settings/${encodeURIComponent(key)}`, {
    method: "PUT",
    body: JSON.stringify({ value })
  });
  return true;
});

function jsonInit(method: string, body?: unknown): RequestInit {
  return { method, body: body === undefined ? undefined : JSON.stringify(body) };
}

const chatPath = (id: string) => `/chat/sessions/${encodeURIComponent(id)}`;

ipcMain.handle("chat:list", async () => {
  const res = await engineJson<{ ok: true; sessions: ChatSession[] }>("/chat/sessions");
  return res.sessions;
});
ipcMain.handle("chat:create", (_event, payload: unknown) =>
  engineJson<ChatSessionDetail>("/chat/sessions", jsonInit("POST", payload))
);
ipcMain.handle("chat:get", (_event, id: string) => engineJson<ChatSessionDetail>(chatPath(id)));
ipcMain.handle("chat:update", (_event, id: string, patch: unknown) =>
  engineJson<ChatSessionDetail>(chatPath(id), jsonInit("PATCH", patch))
);
ipcMain.handle("chat:delete", async (_event, id: string) => {
  await engineJson(chatPath(id), jsonInit("DELETE"));
  return true;
});
ipcMain.handle("chat:send", (_event, id: string, content: string) =>
  engineJson<ChatSessionDetail>(`${chatPath(id)}/messages`, jsonInit("POST", { content }))
);
ipcMain.handle("chat:compact", (_event, id: string) =>
  engineJson<ChatSessionDetail>(`${chatPath(id)}/compact`, jsonInit("POST", {}))
);

ipcMain.handle("skills:list", async () => {
  const res = await engineJson<{ ok: true; skills: Skill[] }>("/skills");
  return res.skills;
});
ipcMain.handle("skills:save", async (_event, id: string | null, input: unknown) => {
  const res = await engineJson<{ ok: true; skill: Skill }>(
    id ? `/skills/${encodeURIComponent(id)}` : "/skills",
    jsonInit(id ? "PATCH" : "POST", input)
  );
  return res.skill;
});
ipcMain.handle("skills:delete", async (_event, id: string) => {
  await engineJson(`/skills/${encodeURIComponent(id)}`, jsonInit("DELETE"));
  return true;
});

ipcMain.handle("models:assignments-get", async () => {
  const res = await engineJson<{ ok: true; assignments: ModelAssignments }>("/model-assignments");
  return res.assignments;
});
ipcMain.handle("models:assignments-set", async (_event, assignments: ModelAssignments) => {
  const res = await engineJson<{ ok: true; assignments: ModelAssignments }>(
    "/model-assignments",
    jsonInit("PUT", assignments)
  );
  return res.assignments;
});

ipcMain.handle("n8n:open-editor", async () => {
  const n8nUrl = supervisor?.getStatus().n8nUrl;
  if (!n8nUrl) return false;
  const editorSession = session.fromPartition("n8n-editor");
  const { owner } = loadOrCreateSecrets(app.getPath("userData"));
  const login = await editorSession.fetch(`${n8nUrl}/rest/login`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ emailOrLdapLoginId: owner.email, password: owner.password })
  });
  if (!login.ok) throw new Error(`Login editor n8n gagal (HTTP ${login.status})`);
  const editorWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    title: "NotulAgentic — n8n Workflow Editor",
    webPreferences: {
      session: editorSession,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  void editorWindow.loadURL(n8nUrl);
  return true;
});

ipcMain.handle("dialog:open-folder", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openDirectory"]
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0] ?? null;
});

ipcMain.handle("window:title-bar-theme", (_event, theme: string) => {
  if (theme !== "light" && theme !== "dark") return;
  titleBarTheme = theme;
  if (process.platform !== "darwin" && mainWindow) {
    mainWindow.setTitleBarOverlay(titleBarOverlay());
  }
});

ipcMain.handle("app:login-item-get", () => isOpenAtLogin());

ipcMain.handle("app:login-item-set", (_event, enabled: boolean) => setOpenAtLogin(Boolean(enabled)));

ipcMain.handle("routines:catalog", async () => {
  return engineJson("/routines/catalog");
});

ipcMain.handle("routines:list", async () => {
  const res = await engineJson<{ ok: true; routines: unknown[] }>("/routines");
  return res.routines;
});

ipcMain.handle("routines:get", async (_event, id: string) => {
  return engineJson(`/routines/${encodeURIComponent(id)}`);
});

ipcMain.handle("routines:create", async (_event, payload: unknown) => {
  const res = await engineJson("/routines", { method: "POST", body: JSON.stringify(payload) });
  void refreshTrayMenu();
  return res;
});

ipcMain.handle("routines:update", async (_event, id: string, payload: unknown) => {
  const res = await engineJson(`/routines/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
  void refreshTrayMenu();
  return res;
});

ipcMain.handle("routines:delete", async (_event, id: string) => {
  await engineJson(`/routines/${encodeURIComponent(id)}`, { method: "DELETE" });
  void refreshTrayMenu();
  return true;
});

ipcMain.handle("routines:validate", async (_event, plan: unknown) => {
  return engineJson("/routines/validate", { method: "POST", body: JSON.stringify({ plan }) });
});

ipcMain.handle("routines:builder", async (_event, payload: unknown) => {
  return engineJson("/routines/builder", { method: "POST", body: JSON.stringify(payload) });
});

ipcMain.handle("routines:dry-run", async (_event, id: string) => {
  const blockerId = powerSaveBlocker.start("prevent-app-suspension");
  try {
    return await engineJson(`/routines/${encodeURIComponent(id)}/dry-run`, {
      method: "POST",
      body: "{}"
    });
  } finally {
    if (powerSaveBlocker.isStarted(blockerId)) powerSaveBlocker.stop(blockerId);
  }
});

ipcMain.handle("routines:run-now", async (_event, id: string, payload?: unknown) => {
  const blockerId = powerSaveBlocker.start("prevent-app-suspension");
  try {
    const res = await engineJson<{ ok: true; run: { status: string; error?: string | null; itemsCount: number } }>(
      `/routines/${encodeURIComponent(id)}/run-now`,
      { method: "POST", body: JSON.stringify(payload ?? {}) }
    );
    if (Notification.isSupported() && res.run.status === "error") {
      new Notification({
        title: "NotulAgentic — Routine gagal",
        body: res.run.error ?? "Terjadi kesalahan saat menjalankan routine."
      }).show();
    }
    return res;
  } finally {
    if (powerSaveBlocker.isStarted(blockerId)) powerSaveBlocker.stop(blockerId);
  }
});

ipcMain.handle("routines:activate", async (_event, id: string) => {
  const res = await engineJson(`/routines/${encodeURIComponent(id)}/activate`, {
    method: "POST",
    body: "{}"
  });
  ensureTray();
  void refreshTrayMenu();
  return res;
});

ipcMain.handle("routines:pause", async (_event, id: string) => {
  const res = await engineJson(`/routines/${encodeURIComponent(id)}/pause`, {
    method: "POST",
    body: "{}"
  });
  void refreshTrayMenu();
  return res;
});

ipcMain.handle("routines:missed", async () => {
  const res = await engineJson<{ ok: true; missed: unknown[] }>("/routines/missed");
  return res.missed;
});

ipcMain.handle("routines:clear-messages", async (_event, id: string) => {
  await engineJson(`/routines/${encodeURIComponent(id)}/messages`, { method: "DELETE" });
  return true;
});

ipcMain.handle("connections:list", async () => {
  return engineJson("/connections");
});

ipcMain.handle(
  "connections:save",
  async (
    _event,
    payload: { id?: string; kind: string; label: string; config: Record<string, unknown>; secret?: string }
  ) => {
    const userDataDir = app.getPath("userData");
    const saved = await engineJson<{ ok: true; connection: { id: string; config: Record<string, unknown> } }>(
      "/connections",
      {
        method: "POST",
        body: JSON.stringify({
          id: payload.id,
          kind: payload.kind,
          label: payload.label,
          config: payload.config
        })
      }
    );
    if (payload.secret && payload.secret.trim()) {
      const ref = `conn-${saved.connection.id}`;
      const keys = loadProviderKeys(userDataDir);
      keys[ref] = payload.secret.trim();
      saveProviderKeys(userDataDir, keys);
      await engineJson("/internal/keys", {
        method: "POST",
        body: JSON.stringify({ ref, apiKey: payload.secret.trim() })
      });
    }
    return saved.connection;
  }
);

ipcMain.handle("connections:delete", async (_event, id: string) => {
  const userDataDir = app.getPath("userData");
  const ref = `conn-${id}`;
  const keys = loadProviderKeys(userDataDir);
  if (keys[ref]) {
    delete keys[ref];
    saveProviderKeys(userDataDir, keys);
    await engineJson(`/internal/keys/${encodeURIComponent(ref)}`, { method: "DELETE" }).catch(
      () => undefined
    );
  }
  await engineJson(`/connections/${encodeURIComponent(id)}`, { method: "DELETE" });
  return true;
});

ipcMain.handle("connections:test", async (_event, id: string) => {
  return engineJson(`/connections/${encodeURIComponent(id)}/test`, { method: "POST", body: "{}" });
});

ipcMain.handle("connections:telegram-discover", async (_event, id: string) => {
  return engineJson(`/connections/${encodeURIComponent(id)}/telegram/discover`, {
    method: "POST",
    body: "{}"
  });
});

ipcMain.handle("recipients:request-email-code", async (_event, payload: unknown) => {
  return engineJson("/verified-recipients/request-email-code", {
    method: "POST",
    body: JSON.stringify(payload)
  });
});

ipcMain.handle("recipients:confirm-email-code", async (_event, payload: unknown) => {
  return engineJson("/verified-recipients/confirm-email-code", {
    method: "POST",
    body: JSON.stringify(payload)
  });
});

ipcMain.handle("recipients:add-telegram", async (_event, payload: unknown) => {
  return engineJson("/verified-recipients/telegram", {
    method: "POST",
    body: JSON.stringify(payload)
  });
});

ipcMain.handle("updater:state", () => {
  return getUpdater().getState();
});

ipcMain.handle("updater:check", async () => {
  return getUpdater().checkForUpdates(false);
});

ipcMain.handle("updater:download", async () => {
  return getUpdater().downloadUpdate();
});

ipcMain.handle("updater:install", async () => {
  const inst = getUpdater();
  if (supervisor) {
    await supervisor.stop();
    supervisor = null;
  }
  inst.launchDownloadedInstaller(app.getPath("exe"));
  shuttingDown = true;
  app.quit();
  return true;
});

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", showMainWindow);
}

app.whenReady().then(async () => {
  if (!gotSingleInstanceLock) return;
  const startInBackground =
    !testRun && (process.argv.includes(BACKGROUND_ARG) || app.getLoginItemSettings().wasOpenedAtLogin);
  if (startInBackground) {
    ensureTray();
  } else {
    createWindow();
  }
  try {
    const status = await startRuntime();
    void refreshTrayMenu();
    if (app.isPackaged && process.env.NA_ELECTRON_SMOKE !== "1" && process.env.NA_M2_E2E !== "1") {
      setTimeout(() => {
        void getUpdater().checkForUpdates(true);
      }, 4000);
    }
    if (process.env.NA_ELECTRON_SMOKE === "1" && mainWindow) {
      const reply = await mainWindow.webContents.executeJavaScript(
        'window.notulagentic.runHelloSpike("uji electron m0")'
      );
      console.log(
        `ELECTRON_SMOKE_RESULT:${JSON.stringify({
          enginePid: status.enginePid,
          n8nPid: status.n8nPid,
          reply
        })}`
      );
      app.quit();
    }
    if (process.env.NA_M2_E2E === "1" && mainWindow) {
      const axeSource = readFileSync(
        path.join(desktopDir, "node_modules", "axe-core", "axe.min.js"),
        "utf8"
      );
      const fixturesDir = path.join(repoRoot, "fixtures");
      const outDocx = path.join(app.getPath("userData"), "e2e-export.docx");
      const e2eResult = await mainWindow.webContents.executeJavaScript(`(async () => {
        const waitCompleted = async (jobId) => {
          const deadline = Date.now() + 30000;
          while (Date.now() < deadline) {
            const data = await window.notulagentic.getJob(jobId);
            if (data.job.status === "completed") return data;
            if (data.job.status === "failed") throw new Error(data.job.error || "job failed");
            await new Promise((r) => setTimeout(r, 300));
          }
          throw new Error("Timeout waiting for job " + jobId);
        };

        const pdfJob = await window.notulagentic.createJob({
          filePath: ${JSON.stringify(path.join(repoRoot, "fixtures", "sample-report.pdf"))},
          mode: { kind: "deterministic" }
        });
        const pdfDone = await waitCompleted(pdfJob.id);
        const docxExp = await window.notulagentic.exportDocx(pdfJob.id, ${JSON.stringify(outDocx)});

        const xlsxJob = await window.notulagentic.createJob({
          filePath: ${JSON.stringify(path.join(fixturesDir, "sample-sales.xlsx"))},
          mode: { kind: "deterministic" }
        });
        const xlsxDone = await waitCompleted(xlsxJob.id);

        const waJob = await window.notulagentic.createJob({
          filePath: ${JSON.stringify(path.join(fixturesDir, "whatsapp-android-id.txt"))},
          mode: { kind: "deterministic" }
        });
        const waDone = await waitCompleted(waJob.id);

        ${axeSource}
        const runAxe = async (theme, reducedTransparency) => {
          document.documentElement.setAttribute("data-theme", theme);
          document.documentElement.setAttribute("data-reduced-transparency", String(reducedTransparency));
          await new Promise((r) => setTimeout(r, 150));
          const res = await window.axe.run(document);
          return res.violations
            .filter((v) => v.impact === "serious" || v.impact === "critical")
            .map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length }));
        };

        const axeLight = await runAxe("light", false);
        const axeDark = await runAxe("dark", false);
        const axeDarkSolid = await runAxe("dark", true);

        return {
          pdfPoints: pdfDone.result?.extractive?.length ?? 0,
          docxBytes: docxExp.sizeBytes ?? 0,
          xlsxSum: xlsxDone.result?.data?.sheets?.[0]?.columns?.find((c) => c.name === "Total")?.numeric?.sum ?? null,
          waMessages: waDone.result?.chatStats?.totalMessages ?? 0,
          waUnanswered: waDone.result?.chatStats?.unansweredQuestions?.length ?? 0,
          axeLight,
          axeDark,
          axeDarkSolid
        };
      })()`);
      console.log(
        `M2_E2E_RESULT:${JSON.stringify({
          enginePid: status.enginePid,
          n8nPid: status.n8nPid,
          ...e2eResult
        })}`
      );
      app.quit();
    }
  } catch (err) {
    console.error("Failed to start runtime:", err);
    if (process.env.NA_ELECTRON_SMOKE === "1" || process.env.NA_M2_E2E === "1") {
      app.exit(1);
    }
  }
});

app.on("window-all-closed", () => {
  if (tray && !forceQuit) return;
  app.quit();
});

app.on("before-quit", (event) => {
  for (const ctrl of activeSseControllers.values()) {
    ctrl.abort();
  }
  activeSseControllers.clear();
  if (shuttingDown || !supervisor) return;
  event.preventDefault();
  shuttingDown = true;
  void supervisor.stop().finally(() => {
    app.quit();
  });
});
