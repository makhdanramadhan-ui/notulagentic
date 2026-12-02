import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { installDataLayout, migrateLegacyData } from "./dataDir.js";

const tempDirs: string[] = [];

function sandbox(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "na-datadir-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe("installDataLayout", () => {
  it("keeps every data path inside the install directory", () => {
    const layout = installDataLayout(path.join("D:", "NotulAgentic", "NotulAgentic.exe"));
    const root = path.join("D:", "NotulAgentic", "data");
    expect(layout.root).toBe(root);
    for (const dir of [layout.temp, layout.logs, layout.crashDumps]) {
      expect(path.dirname(dir)).toBe(root);
    }
  });
});

describe("migrateLegacyData", () => {
  it("moves legacy data into an empty install data folder and removes the old folder", () => {
    const base = sandbox();
    const legacy = path.join(base, "appdata", "@notulagentic", "desktop");
    const target = path.join(base, "install", "data");
    mkdirSync(path.join(legacy, "n8n"), { recursive: true });
    writeFileSync(path.join(legacy, "n8n", "database.sqlite"), "workflows");
    mkdirSync(target, { recursive: true });

    expect(migrateLegacyData(legacy, target)).toBe(true);

    expect(readFileSync(path.join(target, "n8n", "database.sqlite"), "utf8")).toBe("workflows");
    expect(existsSync(legacy)).toBe(false);
    expect(existsSync(path.join(base, "appdata", "@notulagentic"))).toBe(false);
  });

  it("never overwrites data already in the install folder", () => {
    const base = sandbox();
    const legacy = path.join(base, "legacy");
    const target = path.join(base, "data");
    mkdirSync(legacy, { recursive: true });
    mkdirSync(target, { recursive: true });
    writeFileSync(path.join(legacy, "notulagentic.db"), "old");
    writeFileSync(path.join(target, "notulagentic.db"), "current");

    expect(migrateLegacyData(legacy, target)).toBe(false);

    expect(readFileSync(path.join(target, "notulagentic.db"), "utf8")).toBe("current");
    expect(readFileSync(path.join(legacy, "notulagentic.db"), "utf8")).toBe("old");
  });

  it("removes the empty default folder Electron recreates on every launch", () => {
    const base = sandbox();
    const legacy = path.join(base, "appdata", "@notulagentic", "desktop");
    const target = path.join(base, "install", "data");
    mkdirSync(legacy, { recursive: true });
    mkdirSync(target, { recursive: true });
    writeFileSync(path.join(target, "notulagentic.db"), "current");

    expect(migrateLegacyData(legacy, target)).toBe(false);

    expect(existsSync(path.join(base, "appdata", "@notulagentic"))).toBe(false);
    expect(readFileSync(path.join(target, "notulagentic.db"), "utf8")).toBe("current");
  });
});
