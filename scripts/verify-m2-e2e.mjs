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
const tempUserData = mkdtempSync(path.join(os.tmpdir(), "notulagentic-m2-e2e-"));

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
  NA_M2_E2E: "1"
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
  console.error("M2_E2E_TIMEOUT");
  process.exit(1);
}, 180_000);

child.on("exit", async (code) => {
  clearTimeout(timeout);
  await new Promise((r) => setTimeout(r, 800));
  rmSync(tempUserData, { recursive: true, force: true });

  const match = output.match(/M2_E2E_RESULT:(\{.*\})/);
  if (code !== 0 || !match) {
    console.error(`M2_E2E_FAILED (exit ${code})`);
    process.exit(code || 1);
  }
  const result = JSON.parse(match[1]);
  const engineAlive = isPidAlive(result.enginePid);
  const n8nAlive = isPidAlive(result.n8nPid);
  console.log(
    "M2_E2E_VERIFIED:",
    JSON.stringify({ ...result, engineAliveAfterExit: engineAlive, n8nAliveAfterExit: n8nAlive }, null, 2)
  );

  const axeIssues =
    result.axeLight.length + result.axeDark.length + result.axeDarkSolid.length;
  if (
    engineAlive ||
    n8nAlive ||
    result.pdfPoints < 1 ||
    result.docxBytes < 1000 ||
    result.xlsxSum !== 1590 ||
    result.waMessages !== 5 ||
    result.waUnanswered !== 1 ||
    axeIssues > 0
  ) {
    console.error("M2_E2E_ASSERTION_FAILED");
    process.exit(1);
  }
  process.exit(0);
});
