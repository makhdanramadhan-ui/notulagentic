import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  resolveDevSupervisorPaths,
  RuntimeSupervisor
} from "../apps/desktop/dist/main/supervisor.js";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tempUserData = mkdtempSync(path.join(os.tmpdir(), "notulagentic-m0-"));

function isPidAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const paths = resolveDevSupervisorPaths(rootDir, tempUserData);
  const supervisor = new RuntimeSupervisor({
    paths,
    onLog: (source, line) => {
      if (line) console.log(`[${source}] ${line}`);
    }
  });

  const startedAt = Date.now();
  let enginePid;
  let n8nPid;
  try {
    const status = await supervisor.start();
    const coldStartMs = Date.now() - startedAt;
    enginePid = status.enginePid;
    n8nPid = status.n8nPid;

    const unauthRes = await fetch(`${status.n8nUrl}/webhook/na/hello`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "should-fail" })
    });
    const unauthStatus = unauthRes.status;

    const spikeReply = await supervisor.runHelloSpike("uji spike m0");

    const settingsRes = await fetch(`${status.n8nUrl}/rest/settings`);
    const settingsJson = await settingsRes.json();
    const showSetupOnFirstLoad = settingsJson?.data?.userManagement?.showSetupOnFirstLoad;

    const ownerSetupRes = await fetch(`${status.n8nUrl}/rest/owner/setup`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "local@notulagentic.local",
        firstName: "NotulAgentic",
        lastName: "Local",
        password: "LocalOwner!2026Password"
      })
    });
    const ownerSetupStatus = ownerSetupRes.status;

    const settingsAfterRes = await fetch(`${status.n8nUrl}/rest/settings`);
    const settingsAfterJson = await settingsAfterRes.json();
    const showSetupAfter = settingsAfterJson?.data?.userManagement?.showSetupOnFirstLoad;

    await supervisor.stop();
    await new Promise((r) => setTimeout(r, 800));

    const engineAliveAfterStop = isPidAlive(enginePid);
    const n8nAliveAfterStop = isPidAlive(n8nPid);

    const summary = {
      coldStartMs,
      engineUrl: status.engineUrl,
      n8nUrl: status.n8nUrl,
      enginePid,
      n8nPid,
      unauthWebhookStatus: unauthStatus,
      spikeReply,
      showSetupOnFirstLoad,
      ownerSetupStatus,
      showSetupAfter,
      engineAliveAfterStop,
      n8nAliveAfterStop
    };
    console.log("M0_SPIKE_RESULT:", JSON.stringify(summary, null, 2));

    if (unauthStatus !== 401) {
      throw new Error(`Expected 401 for unauthenticated webhook, got ${unauthStatus}`);
    }
    if (!spikeReply.ok || spikeReply.n8nReply.echoed !== "uji spike m0") {
      throw new Error("Spike round-trip payload mismatch");
    }
    if (engineAliveAfterStop || n8nAliveAfterStop) {
      throw new Error(
        `Orphan process detected: engine=${engineAliveAfterStop}, n8n=${n8nAliveAfterStop}`
      );
    }
  } finally {
    await supervisor.stop();
    rmSync(tempUserData, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("M0_SPIKE_FAILED:", err);
  process.exit(1);
});
