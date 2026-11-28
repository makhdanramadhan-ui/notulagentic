/* eslint-disable @typescript-eslint/no-require-imports */
const { chmodSync, cpSync, existsSync, mkdirSync, rmSync } = require("node:fs");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

function copyTree(src, dest, extraExcludeDirs = []) {
  if (!existsSync(src)) {
    throw new Error(`afterPack: source directory missing: ${src}`);
  }
  if (existsSync(dest)) {
    rmSync(dest, { recursive: true, force: true });
  }
  mkdirSync(dest, { recursive: true });

  if (process.platform === "win32") {
    const excludeDirs = ["test", "tests", "__tests__", "docs", "examples", "coverage", ...extraExcludeDirs];
    const args = [
      src,
      dest,
      "/E",
      "/MT:16",
      "/NFL",
      "/NDL",
      "/NJH",
      "/NJS",
      "/NP",
      "/XF",
      "*.map",
      "*.d.ts",
      "*.d.mts",
      "*.d.cts",
      "*.md",
      "*.markdown",
      "/XD",
      ...excludeDirs
    ];
    const res = spawnSync("robocopy", args, { stdio: "inherit" });
    if (res.status === null || res.status >= 8) {
      throw new Error(`robocopy failed (${res.status}) copying ${src} -> ${dest}`);
    }
    return;
  }

  const excluded = new Set(["test", "tests", "__tests__", ...extraExcludeDirs]);
  cpSync(src, dest, {
    recursive: true,
    dereference: true,
    filter: (itemPath) => {
      const base = path.basename(itemPath);
      if (excluded.has(base)) return false;
      if (base.endsWith(".map") || base.endsWith(".d.ts")) return false;
      return true;
    }
  });
}

module.exports = async function afterPack(context) {
  const rootDir = path.resolve(__dirname, "..");
  const resourcesOut =
    context.electronPlatformName === "darwin"
      ? path.join(
          context.appOutDir,
          `${context.packager.appInfo.productFilename}.app`,
          "Contents",
          "Resources"
        )
      : path.join(context.appOutDir, "resources");
  const engineSrc = path.join(rootDir, "apps", "desktop", "build-resources", "engine");
  const engineDest = path.join(resourcesOut, "engine");
  const n8nSrc = path.join(rootDir, "resources", "n8n");
  const n8nDest = path.join(resourcesOut, "n8n");

  console.log("afterPack: copying standalone engine (with node_modules)...");
  copyTree(engineSrc, engineDest, ["src", "scripts"]);

  console.log("afterPack: copying embedded n8n (with node_modules)...");
  copyTree(n8nSrc, n8nDest);

  const n8nBinPath = path.join(n8nDest, "node_modules", "n8n", "bin", "n8n");
  const requiredFiles = [
    path.join(engineDest, "dist", "index.js"),
    path.join(engineDest, "node_modules", "fastify", "package.json"),
    n8nBinPath
  ];
  for (const filePath of requiredFiles) {
    if (!existsSync(filePath)) {
      throw new Error(`afterPack verification failed: missing ${filePath}`);
    }
  }
  if (process.platform !== "win32") {
    chmodSync(n8nBinPath, 0o755);
  }
  console.log("afterPack: verified engine + n8n runtime bundles.");
};
