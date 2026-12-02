import { cpSync, existsSync, readdirSync, renameSync, rmSync, rmdirSync } from "node:fs";
import path from "node:path";

export interface DataLayout {
  root: string;
  temp: string;
  logs: string;
  crashDumps: string;
}

export function installDataLayout(exePath: string): DataLayout {
  const root = path.join(path.dirname(exePath), "data");
  return {
    root,
    temp: path.join(root, "tmp"),
    logs: path.join(root, "logs"),
    crashDumps: path.join(root, "crashes")
  };
}

export function migrateLegacyData(legacyDir: string, targetDir: string): boolean {
  if (path.resolve(legacyDir) === path.resolve(targetDir) || !existsSync(legacyDir)) {
    return false;
  }
  const hasLegacyData = readdirSync(legacyDir).length > 0;
  if (hasLegacyData && existsSync(targetDir) && readdirSync(targetDir).length > 0) {
    return false;
  }

  if (hasLegacyData) {
    const stagingDir = `${targetDir}.migrating`;
    rmSync(stagingDir, { recursive: true, force: true });
    cpSync(legacyDir, stagingDir, { recursive: true });
    rmSync(targetDir, { recursive: true, force: true });
    renameSync(stagingDir, targetDir);
  }
  rmSync(legacyDir, { recursive: true, force: true });

  const legacyParent = path.dirname(legacyDir);
  if (existsSync(legacyParent) && readdirSync(legacyParent).length === 0) {
    rmdirSync(legacyParent);
  }
  return hasLegacyData;
}
