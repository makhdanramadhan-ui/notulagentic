import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const electronBin = path.join(
  rootDir,
  "apps",
  "desktop",
  "node_modules",
  "electron",
  "dist",
  process.platform === "win32" ? "electron.exe" : "electron"
);
const desktopDir = path.join(rootDir, "apps", "desktop");
const tempUserData = mkdtempSync(path.join(os.tmpdir(), "notulagentic-electron-m0-"));

function isPidAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

const childEnv = {
  ...process.env,
  NA_USER_DATA_DIR: tempUserData,
  NA_ELECTRON_SMOKE: "1"
};
delete childEnv.ELECTRON_RUN_AS_NODE;

const child = spawn(electronBin, [desktopDir], {
  env: childEnv,
  stdio: ["ignore", "pipe", "pipe"]
});

let output = "";
child.stdout.on("data", (chunk) => {
  const text = chunk.toString("utf8");
  output += text;
  process.stdout.write(text);
});
child.stderr.on("data", (chunk) => {
  const text = chunk.toString("utf8");
  output += text;
  process.stderr.write(text);
});

const timeout = setTimeout(() => {
  child.kill();
  console.error("ELECTRON_SMOKE_TIMEOUT");
  process.exit(1);
}, 120_000);

child.on("exit", async (code) => {
  clearTimeout(timeout);
  await new Promise((r) => setTimeout(r, 800));
  rmSync(tempUserData, { recursive: true, force: true });

  const match = output.match(/ELECTRON_SMOKE_RESULT:(\{.*\})/);
  if (code !== 0 || !match) {
    console.error(`ELECTRON_SMOKE_FAILED (exit ${code})`);
    process.exit(code || 1);
  }
  const result = JSON.parse(match[1]);
  const engineAlive = isPidAlive(result.enginePid);
  const n8nAlive = isPidAlive(result.n8nPid);
  console.log(
    "ELECTRON_SMOKE_VERIFIED:",
    JSON.stringify({ ...result, engineAliveAfterExit: engineAlive, n8nAliveAfterExit: n8nAlive })
  );
  if (engineAlive || n8nAlive || !result.reply?.ok) {
    process.exit(1);
  }
  process.exit(0);
});
