import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const desktopDir = path.join(rootDir, "apps", "desktop");
const engineSrcDir = path.join(rootDir, "packages", "engine");
const sharedSrcDir = path.join(rootDir, "packages", "shared");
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

console.log("2/3 Building flat standalone @notulagentic/engine...");
if (existsSync(engineDeployDir)) {
  rmSync(engineDeployDir, { recursive: true, force: true });
}
mkdirSync(engineDeployDir, { recursive: true });

const enginePkg = JSON.parse(readFileSync(path.join(engineSrcDir, "package.json"), "utf8"));
const standaloneDeps = { ...(enginePkg.dependencies ?? {}) };
delete standaloneDeps["@notulagentic/shared"];

writeFileSync(
  path.join(engineDeployDir, "package.json"),
  JSON.stringify(
    {
      name: enginePkg.name,
      version: enginePkg.version,
      private: true,
      type: enginePkg.type,
      main: enginePkg.main,
      dependencies: standaloneDeps
    },
    null,
    2
  ),
  "utf8"
);

cpSync(path.join(engineSrcDir, "dist"), path.join(engineDeployDir, "dist"), { recursive: true });
run("npm", ["install", "--omit=dev", "--no-audit", "--no-fund"], engineDeployDir);

const sharedDestDir = path.join(engineDeployDir, "node_modules", "@notulagentic", "shared");
mkdirSync(sharedDestDir, { recursive: true });
cpSync(path.join(sharedSrcDir, "package.json"), path.join(sharedDestDir, "package.json"));
cpSync(path.join(sharedSrcDir, "dist"), path.join(sharedDestDir, "dist"), { recursive: true });

const dirOnly = process.argv.includes("--dir");
const platformFlag =
  process.platform === "darwin" ? "--mac" : process.platform === "linux" ? "--linux" : "--win";
const archFlag = process.arch === "arm64" ? "--arm64" : "--x64";

console.log(
  dirOnly
    ? `3/3 Building unpacked app (${platformFlag} ${archFlag} --dir)...`
    : `3/3 Building installer (${platformFlag} ${archFlag})...`
);
run(
  "pnpm",
  [
    "exec",
    "electron-builder",
    platformFlag,
    archFlag,
    ...(dirOnly ? ["--dir"] : []),
    "--config",
    "electron-builder.yml"
  ],
  desktopDir
);
