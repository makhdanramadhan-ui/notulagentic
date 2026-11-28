import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { RuntimeSupervisor, resolveDevSupervisorPaths } from "../apps/desktop/dist/main/supervisor.js";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmpUserData = mkdtempSync(path.join(os.tmpdir(), "na-r0-spike-"));

const supervisor = new RuntimeSupervisor({
  paths: resolveDevSupervisorPaths(rootDir, tmpUserData),
  ownerCredentials: {
    email: "r0@notulagentic.local",
    password: "Na!R0SpikePass123"
  },
  onLog: (source, line) => {
    if (line && /error|fail|publish|active|ready|owner/i.test(line)) {
      console.log(`[${source}] ${line}`);
    }
  }
});

async function main() {
  const status = await supervisor.start();
  const n8nUrl = status.n8nUrl;
  const engineConn = supervisor.getEngineConnection();
  if (!n8nUrl || !engineConn) {
    throw new Error("Missing n8nUrl or engine connection");
  }
  console.log(`R0: n8n running at ${n8nUrl}, engine at ${engineConn.url}`);

  // Test Opsi A: n8n local owner REST login + POST /rest/workflows + activate while running
  const t0 = Date.now();
  const loginRes = await fetch(`${n8nUrl}/rest/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      emailOrLdapLoginId: "r0@notulagentic.local",
      password: "Na!R0SpikePass123"
    })
  });
  const setCookie = loginRes.headers.getSetCookie?.() ?? [];
  const cookieHeader = setCookie.map((c) => c.split(";")[0]).join("; ");
  console.log(`R0: REST login status=${loginRes.status}, cookies=${setCookie.length}`);

  const testWorkflow = {
    name: "NA R0 Hello Routine",
    active: false,
    nodes: [
      {
        id: "wh1",
        name: "R0 Webhook",
        type: "n8n-nodes-base.webhook",
        typeVersion: 2,
        position: [240, 300],
        webhookId: "na-r0-hello",
        parameters: {
          httpMethod: "POST",
          path: "na/r0-hello",
          responseMode: "lastNode",
          options: {}
        }
      },
      {
        id: "sched1",
        name: "R0 Schedule",
        type: "n8n-nodes-base.scheduleTrigger",
        typeVersion: 1.2,
        position: [240, 500],
        parameters: {
          rule: {
            interval: [{ field: "minutes", minutesInterval: 15 }]
          }
        }
      },
      {
        id: "http1",
        name: "Call Engine Health",
        type: "n8n-nodes-base.httpRequest",
        typeVersion: 4.2,
        position: [520, 400],
        parameters: {
          method: "GET",
          url: `=${engineConn.url}/health`,
          options: {}
        }
      }
    ],
    connections: {
      "R0 Webhook": { main: [[{ node: "Call Engine Health", type: "main", index: 0 }]] },
      "R0 Schedule": { main: [[{ node: "Call Engine Health", type: "main", index: 0 }]] }
    },
    settings: {
      timezone: "Asia/Jakarta"
    }
  };

  let activatedVia = "none";
  let workflowId = "";

  if (loginRes.ok && cookieHeader) {
    const createRes = await fetch(`${n8nUrl}/rest/workflows`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: cookieHeader
      },
      body: JSON.stringify(testWorkflow)
    });
    const createBody = await createRes.json();
    workflowId = createBody?.data?.id ?? "";
    const versionId = createBody?.data?.versionId ?? "";
    console.log(`R0: POST /rest/workflows status=${createRes.status} id=${workflowId}`);

    if (workflowId) {
      const actRes = await fetch(`${n8nUrl}/rest/workflows/${workflowId}/activate`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: cookieHeader
        },
        body: JSON.stringify({ versionId })
      });
      console.log(`R0: POST /rest/workflows/${workflowId}/activate status=${actRes.status}`);
      if (actRes.ok) {
        activatedVia = "rest-api";
      }
    }
  }

  if (activatedVia === "none") {
    // Fallback Opsi B: CLI import + publish while running
    const wfFile = path.join(tmpUserData, "r0-wf.json");
    writeFileSync(wfFile, JSON.stringify({ id: "na-r0-cli", ...testWorkflow }), "utf8");
    const paths = resolveDevSupervisorPaths(rootDir, tmpUserData);
    const cliEnv = {
      ...process.env,
      N8N_USER_FOLDER: paths.n8nUserFolder
    };
    const imp = spawnSync(paths.nodeBin, [paths.n8nBin, "import:workflow", `--input=${wfFile}`], {
      env: cliEnv,
      encoding: "utf8"
    });
    const pub = spawnSync(paths.nodeBin, [paths.n8nBin, "publish:workflow", "--id=na-r0-cli"], {
      env: cliEnv,
      encoding: "utf8"
    });
    console.log(`R0: CLI import=${imp.status}, publish=${pub.status}`);
    if (imp.status === 0 && pub.status === 0) {
      activatedVia = "cli";
      workflowId = "na-r0-cli";
    }
  }

  // Wait until webhook /webhook/na/r0-hello responds != 404
  let readyMs = -1;
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    const res = await fetch(`${n8nUrl}/webhook/na/r0-hello`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}"
    });
    if (res.status !== 404) {
      readyMs = Date.now() - t0;
      const body = await res.text();
      console.log(`R0: LIVE WEBHOOK OK (${res.status}) in ${readyMs}ms -> ${body.slice(0, 120)}`);
      break;
    }
    await new Promise((r) => setTimeout(r, 300));
  }

  console.log(
    `R0_SPIKE_RESULT:${JSON.stringify({
      activatedVia,
      workflowId,
      readyMs,
      withinTarget20s: readyMs >= 0 && readyMs <= 20_000
    })}`
  );
  if (readyMs < 0) {
    throw new Error("R0 spike failed: webhook did not become active within 25s");
  }
}

main()
  .catch((err) => {
    console.error("R0 spike error:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await supervisor.stop();
    rmSync(tmpUserData, { recursive: true, force: true });
  });
