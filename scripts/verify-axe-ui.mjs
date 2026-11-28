import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmpDir = mkdtempSync(path.join(os.tmpdir(), "notulagentic-axe-"));
const preloadPath = path.join(tmpDir, "preload.cjs");
const mainPath = path.join(tmpDir, "main.cjs");
const htmlPath = path.join(rootDir, "apps", "desktop", "dist", "renderer", "index.html");
const axePath = path.join(rootDir, "apps", "desktop", "node_modules", "axe-core", "axe.min.js");
const electronBin = path.join(
  rootDir,
  "apps",
  "desktop",
  "node_modules",
  "electron",
  "dist",
  process.platform === "win32" ? "electron.exe" : "electron"
);

writeFileSync(
  preloadPath,
  `const { contextBridge } = require("electron");
contextBridge.exposeInMainWorld("notulagentic", {
  getStatus: async () => ({ engine: "ready", workflow: "ready", n8n: "ready", n8nUrl: "http://127.0.0.1:5678" }),
  onStatus: () => () => {},
  listJobs: async () => [],
  getJob: async () => ({ job: null, result: null }),
  onJobEvent: () => () => {},
  openN8nEditor: async () => true
});
`
);

writeFileSync(
  mainPath,
  `const fs = require("node:fs");
const { app, BrowserWindow } = require("electron");
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    webPreferences: {
      preload: ${JSON.stringify(preloadPath)},
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  await win.loadFile(${JSON.stringify(htmlPath)});
  await new Promise((r) => setTimeout(r, 400));
  const axeSource = fs.readFileSync(${JSON.stringify(axePath)}, "utf8");
  const report = await win.webContents.executeJavaScript(\`(async () => {
    \${axeSource}
    const check = async (theme, solid) => {
      document.documentElement.setAttribute("data-theme", theme);
      document.documentElement.setAttribute("data-reduced-transparency", String(solid));
      await new Promise((r) => setTimeout(r, 150));
      const r = await window.axe.run(document);
      return r.violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => ({
          id: v.id,
          impact: v.impact,
          nodes: v.nodes.map((n) => ({ html: n.html.slice(0, 140), summary: n.failureSummary }))
        }));
    };
    return {
      light: await check("light", false),
      dark: await check("dark", false),
      darkSolid: await check("dark", true)
    };
  })()\`);
  console.log(JSON.stringify(report, null, 2));
  const total = report.light.length + report.dark.length + report.darkSolid.length;
  app.exit(total > 0 ? 1 : 0);
});
`
);

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronBin, [mainPath], { env, stdio: "inherit" });
child.on("exit", (code) => {
  rmSync(tmpDir, { recursive: true, force: true });
  process.exit(code ?? 1);
});
