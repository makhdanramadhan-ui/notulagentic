import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AppUpdater, compareSemver, selectPlatformAsset } from "./updater.js";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe("updater helpers", () => {
  it("compares semver strings with or without v prefix", () => {
    expect(compareSemver("v0.2.0", "0.1.0")).toBe(1);
    expect(compareSemver("0.1.0", "v0.1.0")).toBe(0);
    expect(compareSemver("0.1.0", "0.1.1")).toBe(-1);
    expect(compareSemver("v1.0.0", "0.9.9")).toBe(1);
  });

  it("selects the matching installer asset for Windows, macOS, and Linux", () => {
    const assets = [
      { name: "other.exe", browser_download_url: "https://example.com/o.exe", size: 10 },
      { name: "notulagentic_installer.exe", browser_download_url: "https://example.com/n.exe", size: 20 },
      { name: "NotulAgentic-mac-arm64.dmg", browser_download_url: "https://example.com/arm.dmg", size: 30 },
      { name: "NotulAgentic-mac-x64.dmg", browser_download_url: "https://example.com/x64.dmg", size: 30 },
      { name: "NotulAgentic.AppImage", browser_download_url: "https://example.com/lin.AppImage", size: 40 }
    ];
    expect(selectPlatformAsset(assets, "win32", "x64")?.name).toBe("notulagentic_installer.exe");
    expect(selectPlatformAsset(assets, "darwin", "arm64")?.name).toBe("NotulAgentic-mac-arm64.dmg");
    expect(selectPlatformAsset(assets, "darwin", "x64")?.name).toBe("NotulAgentic-mac-x64.dmg");
    expect(selectPlatformAsset(assets, "linux", "x64")?.name).toBe("NotulAgentic.AppImage");
  });
});

describe("AppUpdater", () => {
  it("detects a newer GitHub release and downloads the installer for this platform", async () => {
    const payload = Buffer.from("mock-installer-binary-content");
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), "na-updater-test-"));
    tempDirs.push(tmpDir);

    const server = createServer((req, res) => {
      if (req.url === "/repos/owner/repo/releases/latest") {
        const addr = server.address();
        const port = typeof addr === "object" && addr ? addr.port : 0;
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            tag_name: "v0.2.0",
            html_url: "https://github.com/owner/repo/releases/tag/v0.2.0",
            body: "Perbaikan performa dan auto-update",
            assets: [
              "notulagentic_installer.exe",
              "NotulAgentic-mac-arm64.dmg",
              "NotulAgentic-mac-x64.dmg",
              "NotulAgentic.AppImage"
            ].map((name) => ({
              name,
              browser_download_url: `http://127.0.0.1:${port}/download/installer`,
              size: payload.length
            }))
          })
        );
        return;
      }
      if (req.url === "/download/installer") {
        res.writeHead(200, {
          "content-type": "application/octet-stream",
          "content-length": String(payload.length)
        });
        res.end(payload);
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    try {
      const updater = new AppUpdater({
        currentVersion: "0.1.0",
        repo: "owner/repo",
        apiBaseUrl: `http://127.0.0.1:${port}`,
        downloadDir: tmpDir
      });

      const checked = await updater.checkForUpdates();
      expect(checked.status).toBe("available");
      expect(checked.latestVersion).toBe("0.2.0");

      const downloaded = await updater.downloadUpdate();
      expect(downloaded.status).toBe("downloaded");
      expect(downloaded.progress).toBe(100);
      expect(downloaded.downloadedPath).toBeTruthy();
      expect(readFileSync(downloaded.downloadedPath!).equals(payload)).toBe(true);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
