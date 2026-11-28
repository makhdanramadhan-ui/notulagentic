import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import electron from "electron";
import type {
  CreateJobRequest,
  JobEvent,
  JobRecord,
  ProviderProfile,
  Result,
  RuntimeStatus
} from "@notulagentic/shared";
import {
  resolveSupervisorPaths,
  RuntimeSupervisor,
  type OwnerCredentials
} from "./supervisor.js";
import { AppUpdater, type UpdateState } from "./updater.js";

const { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, safeStorage } = electron;

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(currentDir, "..", "..");
const repoRoot = path.resolve(desktopDir, "..", "..");

if (process.env.NA_USER_DATA_DIR) {
  app.setPath("userData", process.env.NA_USER_DATA_DIR);
}

interface StoredRuntimeSecrets {
  webhookSecret: string;
  owner: OwnerCredentials;
}

type ProviderKeyMap = Record<string, string>;

let mainWindow: InstanceType<typeof BrowserWindow> | null = null;
let supervisor: RuntimeSupervisor | null = null;
let updater: AppUpdater | null = null;
let shuttingDown = false;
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
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed.error) msg = parsed.error;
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
  supervisor = new RuntimeSupervisor({
    paths,
    webhookSecret: secrets.webhookSecret,
    ownerCredentials: secrets.owner,
    onStatus: broadcastStatus,
    onLog: (source, line) => {
      if (line) console.log(`[${source}] ${line}`);
    }
  });
  const status = await supervisor.start();
  await syncProviderKeysToEngine(userDataDir);
  return status;
}

function createWindow(): void {
  Menu.setApplicationMenu(null);
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 680,
    autoHideMenuBar: true,
    show: process.env.NA_ELECTRON_SMOKE !== "1" && process.env.NA_M2_E2E !== "1",
    title: "NotulAgentic",
    webPreferences: {
      preload: path.join(desktopDir, "dist", "preload", "index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  void mainWindow.loadFile(path.join(desktopDir, "dist", "renderer", "index.html"));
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
  async (_event, payload: { baseUrl: string; apiKeyRef?: string; apiKey?: string }) => {
    const res = await engineJson<{ ok: true; models: string[] }>("/llm/models", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    return res.models;
  }
);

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

ipcMain.handle("n8n:open-editor", () => {
  const n8nUrl = supervisor?.getStatus().n8nUrl;
  if (!n8nUrl) return false;
  const editorWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    title: "NotulAgentic — n8n Workflow Editor",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  void editorWindow.loadURL(n8nUrl);
  return true;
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

app.whenReady().then(async () => {
  createWindow();
  try {
    const status = await startRuntime();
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
