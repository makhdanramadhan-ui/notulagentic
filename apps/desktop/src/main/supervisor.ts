import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import type { RuntimeStatus, SpikeHelloResponse } from "@notulagentic/shared";
import { SpikeHelloResponseSchema } from "@notulagentic/shared";
import { findFreePort } from "./ports.js";

export interface SupervisorPaths {
  nodeBin: string;
  engineEntry: string;
  n8nBin: string;
  workflowsDir: string;
  promptsDir?: string;
  n8nUserFolder: string;
  dataDir: string;
}

const PUBLISH_WORKFLOW_IDS = [
  "na-hello-v1",
  "na-document-v1",
  "na-data-v1",
  "na-chat-v1",
  "na-meeting-v1"
] as const;

const WORKFLOW_BUNDLE_VERSION = "m4-v1";

export interface OwnerCredentials {
  email: string;
  password: string;
}

export interface SupervisorOptions {
  paths: SupervisorPaths;
  webhookSecret?: string;
  ownerCredentials?: OwnerCredentials;
  onStatus?: (status: RuntimeStatus) => void;
  onLog?: (source: "engine" | "n8n" | "supervisor", line: string) => void;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHttpOk(
  url: string,
  timeoutMs: number,
  proc?: ChildProcess | null,
  getLastLog?: () => string
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError = "";
  while (Date.now() < deadline) {
    if (proc && proc.exitCode !== null) {
      const tail = getLastLog?.() ? ` — ${getLastLog()}` : "";
      throw new Error(`Process exited early with code ${proc.exitCode} while waiting for ${url}${tail}`);
    }
    try {
      const res = await fetch(url);
      if (res.ok) return;
      lastError = `HTTP ${res.status}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    await sleep(300);
  }
  const tail = getLastLog?.() ? ` — ${getLastLog()}` : "";
  throw new Error(`Timed out waiting for ${url} (${lastError})${tail}`);
}

async function waitForWebhookRegistered(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastStatus = "no-response";
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}"
      });
      if (res.status !== 404) return;
      lastStatus = `HTTP ${res.status}`;
    } catch (err) {
      lastStatus = err instanceof Error ? err.message : String(err);
    }
    await sleep(400);
  }
  throw new Error(`Timed out waiting for webhook registration at ${url} (${lastStatus})`);
}

function killProcessTree(child: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    const pid = child.pid;
    if (!pid || child.exitCode !== null) {
      resolve();
      return;
    }

    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };

    child.once("exit", done);

    if (process.platform === "win32") {
      spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], {
        windowsHide: true,
        stdio: "ignore"
      });
      setTimeout(done, 500);
      return;
    }

    try {
      child.kill("SIGTERM");
    } catch {
      done();
      return;
    }

    setTimeout(() => {
      if (!settled) {
        try {
          child.kill("SIGKILL");
        } catch {
          // Process already exited.
        }
        done();
      }
    }, 3000);
  });
}

export class RuntimeSupervisor {
  private readonly options: SupervisorOptions;
  private readonly sessionToken = randomBytes(32).toString("hex");
  private readonly webhookSecret: string;
  private engineProc: ChildProcess | null = null;
  private n8nProc: ChildProcess | null = null;
  private status: RuntimeStatus = {
    engine: "pending",
    n8n: "pending",
    workflow: "pending"
  };

  constructor(options: SupervisorOptions) {
    this.options = options;
    this.webhookSecret = options.webhookSecret ?? randomBytes(32).toString("hex");
  }

  getStatus(): RuntimeStatus {
    return { ...this.status };
  }

  getEngineConnection(): { url: string; token: string } | null {
    if (!this.status.engineUrl) return null;
    return { url: this.status.engineUrl, token: this.sessionToken };
  }

  private emitStatus(patch: Partial<RuntimeStatus>): void {
    this.status = { ...this.status, ...patch };
    this.options.onStatus?.(this.getStatus());
  }

  private log(source: "engine" | "n8n" | "supervisor", message: string): void {
    this.options.onLog?.(source, message);
  }

  private buildN8nEnv(
    engineUrl: string,
    n8nPort: number,
    brokerPort: number
  ): NodeJS.ProcessEnv {
    return {
      ...process.env,
      N8N_HOST: "127.0.0.1",
      N8N_LISTEN_ADDRESS: "127.0.0.1",
      N8N_PORT: String(n8nPort),
      N8N_PROTOCOL: "http",
      N8N_RUNNERS_BROKER_LISTEN_ADDRESS: "127.0.0.1",
      N8N_RUNNERS_BROKER_PORT: String(brokerPort),
      N8N_USER_FOLDER: this.options.paths.n8nUserFolder,
      N8N_DIAGNOSTICS_ENABLED: "false",
      N8N_PERSONALIZATION_ENABLED: "false",
      N8N_VERSION_NOTIFICATIONS_ENABLED: "false",
      N8N_TEMPLATES_ENABLED: "false",
      N8N_HIRING_BANNER_ENABLED: "false",
      N8N_BLOCK_ENV_ACCESS_IN_NODE: "false",
      DB_PING_INTERVAL_SECONDS: "15",
      DB_PING_TIMEOUT_MS: "60000",
      DB_PING_MAX_FAILURES_BEFORE_RECOVERY: "10",
      EXECUTIONS_DATA_SAVE_ON_SUCCESS: "none",
      EXECUTIONS_DATA_SAVE_ON_ERROR: "all",
      EXECUTIONS_DATA_PRUNE: "true",
      EXECUTIONS_DATA_MAX_AGE: "168",
      NA_ENGINE_URL: engineUrl,
      NA_WEBHOOK_SECRET: this.webhookSecret,
      NA_SESSION_TOKEN: this.sessionToken
    };
  }

  private runN8nCli(args: string[], env: NodeJS.ProcessEnv): Promise<string> {
    return new Promise((resolve, reject) => {
      const proc = spawn(this.options.paths.nodeBin, [this.options.paths.n8nBin, ...args], {
        env,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"]
      });
      let out = "";
      proc.stdout.on("data", (chunk: Buffer) => {
        const text = chunk.toString("utf8");
        out += text;
        this.log("n8n", text.trimEnd());
      });
      proc.stderr.on("data", (chunk: Buffer) => {
        const text = chunk.toString("utf8");
        out += text;
        this.log("n8n", text.trimEnd());
      });
      proc.on("error", reject);
      proc.on("exit", (code) => {
        if (code === 0) resolve(out);
        else reject(new Error(`n8n ${args.join(" ")} failed (exit ${code}): ${out.slice(-400)}`));
      });
    });
  }

  async start(): Promise<RuntimeStatus> {
    const { nodeBin, engineEntry, n8nBin, workflowsDir, n8nUserFolder, dataDir } =
      this.options.paths;

    try {
      if (!existsSync(nodeBin)) throw new Error(`Bundled Node.js not found: ${nodeBin}`);
      if (!existsSync(engineEntry)) throw new Error(`Engine entry not found: ${engineEntry}`);
      if (!existsSync(n8nBin)) throw new Error(`Embedded n8n not found: ${n8nBin}`);
      if (!existsSync(workflowsDir)) throw new Error(`Workflows dir not found: ${workflowsDir}`);

      mkdirSync(n8nUserFolder, { recursive: true });
      mkdirSync(dataDir, { recursive: true });

      const enginePort = await findFreePort("127.0.0.1");
      const n8nPort = await findFreePort("127.0.0.1");
      const brokerPort = await findFreePort("127.0.0.1");
      const engineUrl = `http://127.0.0.1:${enginePort}`;
      const n8nUrl = `http://127.0.0.1:${n8nPort}`;

      this.emitStatus({
        engine: "starting",
        n8n: "pending",
        workflow: "pending",
        engineUrl,
        n8nUrl,
        error: undefined
      });
      this.engineProc = spawn(nodeBin, [engineEntry], {
        env: {
          ...process.env,
          NA_ENGINE_PORT: String(enginePort),
          NA_SESSION_TOKEN: this.sessionToken,
          NA_N8N_URL: n8nUrl,
          NA_WEBHOOK_SECRET: this.webhookSecret,
          NA_DATA_DIR: dataDir,
          ...(this.options.ownerCredentials
            ? {
                NA_N8N_OWNER_EMAIL: this.options.ownerCredentials.email,
                NA_N8N_OWNER_PASSWORD: this.options.ownerCredentials.password
              }
            : {}),
          ...(this.options.paths.promptsDir ? { NA_PROMPTS_DIR: this.options.paths.promptsDir } : {})
        },
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"]
      });
      let lastEngineLog = "";
      this.engineProc.stdout?.on("data", (chunk: Buffer) => {
        const line = chunk.toString("utf8").trimEnd();
        if (line) lastEngineLog = line.slice(-240);
        this.log("engine", line);
      });
      this.engineProc.stderr?.on("data", (chunk: Buffer) => {
        const line = chunk.toString("utf8").trimEnd();
        if (line) lastEngineLog = line.slice(-240);
        this.log("engine", line);
      });

      await waitForHttpOk(`${engineUrl}/health`, 30_000, this.engineProc, () => lastEngineLog);
      this.emitStatus({ engine: "ready", enginePid: this.engineProc.pid });

      const n8nEnv = this.buildN8nEnv(engineUrl, n8nPort, brokerPort);
      this.emitStatus({ workflow: "starting" });
      const markerPath = path.join(n8nUserFolder, ".na-workflows-version");
      const installedMarker = existsSync(markerPath)
        ? readFileSync(markerPath, "utf8").trim()
        : "";
      if (installedMarker !== WORKFLOW_BUNDLE_VERSION) {
        await this.runN8nCli(["import:workflow", "--separate", `--input=${workflowsDir}`], n8nEnv);
        for (const id of PUBLISH_WORKFLOW_IDS) {
          await this.runN8nCli(["publish:workflow", `--id=${id}`], n8nEnv);
        }
        writeFileSync(markerPath, WORKFLOW_BUNDLE_VERSION, "utf8");
      }
      this.emitStatus({ workflow: "ready" });

      this.emitStatus({ n8n: "starting" });
      this.n8nProc = spawn(nodeBin, [n8nBin, "start"], {
        env: n8nEnv,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"]
      });
      let lastN8nLog = "";
      this.n8nProc.stdout?.on("data", (chunk: Buffer) => {
        const line = chunk.toString("utf8").trimEnd();
        if (line) lastN8nLog = line.slice(-240);
        this.log("n8n", line);
      });
      this.n8nProc.stderr?.on("data", (chunk: Buffer) => {
        const line = chunk.toString("utf8").trimEnd();
        if (line) lastN8nLog = line.slice(-240);
        this.log("n8n", line);
      });

      await waitForHttpOk(`${n8nUrl}/healthz/readiness`, 600_000, this.n8nProc, () => lastN8nLog);
      await waitForWebhookRegistered(`${n8nUrl}/webhook/na/hello`, 30_000);
      await waitForWebhookRegistered(`${n8nUrl}/webhook/na/document`, 30_000);
      if (this.options.ownerCredentials) {
        await this.ensureOwnerSetup(n8nUrl, this.options.ownerCredentials);
      }
      this.emitStatus({ n8n: "ready", n8nPid: this.n8nProc.pid });

      return this.getStatus();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.emitStatus({
        engine: this.status.engine === "ready" ? "ready" : "error",
        workflow: this.status.workflow === "ready" ? "ready" : "error",
        n8n: this.status.n8n === "ready" ? "ready" : "error",
        error: message
      });
      if (this.status.engine === "ready") {
        await this.stopN8n();
      } else {
        await this.stop();
      }
      throw err;
    }
  }

  private async ensureOwnerSetup(n8nUrl: string, creds: OwnerCredentials): Promise<void> {
    const settingsRes = await fetch(`${n8nUrl}/rest/settings`);
    if (!settingsRes.ok) return;
    const settings = (await settingsRes.json()) as {
      data?: { userManagement?: { showSetupOnFirstLoad?: boolean } };
    };
    if (!settings.data?.userManagement?.showSetupOnFirstLoad) {
      return;
    }
    const setupRes = await fetch(`${n8nUrl}/rest/owner/setup`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: creds.email,
        firstName: "NotulAgentic",
        lastName: "Local",
        password: creds.password
      })
    });
    if (!setupRes.ok) {
      const body = await setupRes.text();
      throw new Error(`n8n owner setup failed (${setupRes.status}): ${body.slice(0, 300)}`);
    }
  }

  async runHelloSpike(message: string): Promise<SpikeHelloResponse> {
    if (!this.status.engineUrl) {
      throw new Error("Engine is not running");
    }
    const res = await fetch(`${this.status.engineUrl}/spike/hello`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-na-token": this.sessionToken
      },
      body: JSON.stringify({ message })
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Engine /spike/hello failed (${res.status}): ${text}`);
    }
    return SpikeHelloResponseSchema.parse(JSON.parse(text));
  }

  private async stopN8n(): Promise<void> {
    if (!this.n8nProc) return;
    const proc = this.n8nProc;
    this.n8nProc = null;
    await killProcessTree(proc);
  }

  async stop(): Promise<void> {
    const tasks: Promise<void>[] = [this.stopN8n()];
    if (this.engineProc) {
      const proc = this.engineProc;
      this.engineProc = null;
      tasks.push(killProcessTree(proc));
    }
    await Promise.all(tasks);
  }
}

export function resolveDevSupervisorPaths(repoRoot: string, userDataDir: string): SupervisorPaths {
  const platformArch = `${process.platform}-${process.arch}`;
  const nodeFile = process.platform === "win32" ? "node.exe" : "node";
  return {
    nodeBin: path.join(repoRoot, "resources", "bin", platformArch, nodeFile),
    engineEntry: path.join(repoRoot, "packages", "engine", "dist", "index.js"),
    n8nBin: path.join(repoRoot, "resources", "n8n", "node_modules", "n8n", "bin", "n8n"),
    workflowsDir: path.join(repoRoot, "workflows"),
    promptsDir: path.join(repoRoot, "resources", "prompts"),
    n8nUserFolder: path.join(userDataDir, "n8n"),
    dataDir: path.join(userDataDir, "data")
  };
}

export function resolveSupervisorPaths(opts: {
  isPackaged: boolean;
  repoRoot: string;
  resourcesPath: string;
  userDataDir: string;
}): SupervisorPaths {
  if (!opts.isPackaged) {
    return resolveDevSupervisorPaths(opts.repoRoot, opts.userDataDir);
  }
  const platformArch = `${process.platform}-${process.arch}`;
  const nodeFile = process.platform === "win32" ? "node.exe" : "node";
  return {
    nodeBin: path.join(opts.resourcesPath, "bin", platformArch, nodeFile),
    engineEntry: path.join(opts.resourcesPath, "engine", "dist", "index.js"),
    n8nBin: path.join(opts.resourcesPath, "n8n", "node_modules", "n8n", "bin", "n8n"),
    workflowsDir: path.join(opts.resourcesPath, "workflows"),
    promptsDir: path.join(opts.resourcesPath, "prompts"),
    n8nUserFolder: path.join(opts.userDataDir, "n8n"),
    dataDir: path.join(opts.userDataDir, "data")
  };
}
