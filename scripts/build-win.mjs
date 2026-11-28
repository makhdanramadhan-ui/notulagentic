import { existsSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const desktopDir = path.join(rootDir, "apps", "desktop");
const engineDeployDir = path.join(desktopDir, "build-resources", "engine");

function run(cmd, args, cwd) {
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32"
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

console.log("1/3 Building workspace packages...");
run("pnpm", ["build"], rootDir);

console.log("2/3 Deploying standalone @notulagentic/engine...");
if (existsSync(engineDeployDir)) {
  rmSync(engineDeployDir, { recursive: true, force: true });
}
run(
  "pnpm",
  ["--filter", "@notulagentic/engine", "deploy", "--prod", "--legacy", engineDeployDir],
  rootDir
);

console.log("3/3 Building Windows NSIS installer (.exe)...");
run(
  "pnpm",
  ["exec", "electron-builder", "--win", "--x64", "--config", "electron-builder.yml"],
  desktopDir
);
