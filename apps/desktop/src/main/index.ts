import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import electron from "electron";
const { app, BrowserWindow, ipcMain, safeStorage } = electron;
import type { RuntimeStatus } from "@notulagentic/shared";
import {
  resolveDevSupervisorPaths,
  RuntimeSupervisor,
  type OwnerCredentials
} from "./supervisor.js";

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

let mainWindow: InstanceType<typeof BrowserWindow> | null = null;
let supervisor: RuntimeSupervisor | null = null;
let shuttingDown = false;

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

async function startRuntime(): Promise<RuntimeStatus> {
  if (supervisor) {
    await supervisor.stop();
  }
  const userDataDir = app.getPath("userData");
  const secrets = loadOrCreateSecrets(userDataDir);
  const paths = resolveDevSupervisorPaths(repoRoot, userDataDir);
  supervisor = new RuntimeSupervisor({
    paths,
    webhookSecret: secrets.webhookSecret,
    ownerCredentials: secrets.owner,
    onStatus: broadcastStatus,
    onLog: (source, line) => {
      if (line) console.log(`[${source}] ${line}`);
    }
  });
  return supervisor.start();
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1080,
    height: 720,
    minWidth: 1024,
    minHeight: 680,
    show: process.env.NA_ELECTRON_SMOKE !== "1",
    title: "NotulAgentic — M0 Spike",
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
  if (!supervisor) {
    throw new Error("Supervisor is not initialized");
  }
  return supervisor.runHelloSpike(message);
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

app.whenReady().then(async () => {
  createWindow();
  try {
    const status = await startRuntime();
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
  } catch (err) {
    console.error("Failed to start runtime:", err);
    if (process.env.NA_ELECTRON_SMOKE === "1") {
      app.exit(1);
    }
  }
});

app.on("window-all-closed", () => {
  app.quit();
});

app.on("before-quit", (event) => {
  if (shuttingDown || !supervisor) return;
  event.preventDefault();
  shuttingDown = true;
  void supervisor.stop().finally(() => {
    app.quit();
  });
});
