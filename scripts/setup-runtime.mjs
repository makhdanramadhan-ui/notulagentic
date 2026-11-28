import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const N8N_VERSION = "2.49.8";
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const platformArch = `${process.platform}-${process.arch}`;
const binDir = path.join(rootDir, "resources", "bin", platformArch);
const nodeFileName = process.platform === "win32" ? "node.exe" : "node";
const targetNodePath = path.join(binDir, nodeFileName);
const n8nDir = path.join(rootDir, "resources", "n8n");

mkdirSync(binDir, { recursive: true });
mkdirSync(n8nDir, { recursive: true });

if (!existsSync(targetNodePath)) {
  copyFileSync(process.execPath, targetNodePath);
  console.log(`Copied Node.js binary to ${targetNodePath}`);
} else {
  console.log(`Node.js binary already present at ${targetNodePath}`);
}

const n8nPkgPath = path.join(n8nDir, "package.json");
if (!existsSync(n8nPkgPath)) {
  writeFileSync(
    n8nPkgPath,
    JSON.stringify(
      {
        name: "notulagentic-embedded-n8n",
        private: true,
        dependencies: {
          n8n: N8N_VERSION
        }
      },
      null,
      2
    ) + "\n",
    "utf8"
  );
}

const n8nBinPath = path.join(n8nDir, "node_modules", "n8n", "bin", "n8n");
if (!existsSync(n8nBinPath)) {
  console.log(`Installing n8n@${N8N_VERSION} into ${n8nDir}...`);
  const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
  const result = spawnSync(
    npmCmd,
    ["install", "--omit=dev", "--no-audit", "--no-fund"],
    {
      cwd: n8nDir,
      stdio: "inherit",
      shell: process.platform === "win32"
    }
  );
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
} else {
  console.log(`n8n@${N8N_VERSION} already installed at ${n8nDir}`);
}
