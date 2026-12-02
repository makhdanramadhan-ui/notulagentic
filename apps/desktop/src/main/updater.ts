import { chmodSync, createWriteStream, existsSync, renameSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

export type UpdateStatusKind =
  | "idle"
  | "checking"
  | "available"
  | "not-available"
  | "downloading"
  | "downloaded"
  | "error";

export interface UpdateState {
  status: UpdateStatusKind;
  currentVersion: string;
  latestVersion?: string;
  releaseUrl?: string;
  releaseNotes?: string;
  downloadUrl?: string;
  totalBytes?: number;
  downloadedBytes?: number;
  progress?: number;
  downloadedPath?: string;
  error?: string;
}

export interface GithubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

interface GithubLatestRelease {
  tag_name?: string;
  html_url?: string;
  body?: string;
  assets?: GithubReleaseAsset[];
}

export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, "").split("-")[0] ?? "0.0.0";
}

export function compareSemver(a: string, b: string): number {
  const pa = normalizeVersion(a).split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split(".").map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va !== vb) return va > vb ? 1 : -1;
  }
  return 0;
}

export function selectPlatformAsset(
  assets: GithubReleaseAsset[],
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch
): GithubReleaseAsset | null {
  if (platform === "win32") {
    const exact = assets.find((a) => a.name.toLowerCase() === "notulagentic_installer.exe");
    if (exact) return exact;
    return assets.find((a) => a.name.toLowerCase().endsWith(".exe")) ?? null;
  }
  if (platform === "darwin") {
    const target = `notulagentic-mac-${arch}.dmg`;
    const exact = assets.find((a) => a.name.toLowerCase() === target);
    if (exact) return exact;
    return assets.find((a) => a.name.toLowerCase().endsWith(".dmg")) ?? null;
  }
  if (platform === "linux") {
    const exact = assets.find((a) => a.name.toLowerCase() === "notulagentic.appimage");
    if (exact) return exact;
    return assets.find((a) => a.name.toLowerCase().endsWith(".appimage")) ?? null;
  }
  return null;
}

export interface AppUpdaterOptions {
  currentVersion: string;
  repo?: string;
  apiBaseUrl?: string;
  downloadDir?: string;
  onStateChange?: (state: UpdateState) => void;
}

export class AppUpdater {
  private readonly repo: string;
  private readonly apiBaseUrl: string;
  private readonly downloadDir: string;
  private readonly onStateChange?: (state: UpdateState) => void;
  private state: UpdateState;
  private activeDownload: Promise<UpdateState> | null = null;

  constructor(options: AppUpdaterOptions) {
    this.repo = options.repo ?? "makhdanramadhan-ui/notulagentic";
    this.apiBaseUrl = (options.apiBaseUrl ?? "https://api.github.com").replace(/\/$/, "");
    this.downloadDir = options.downloadDir ?? os.tmpdir();
    this.onStateChange = options.onStateChange;
    this.state = {
      status: "idle",
      currentVersion: normalizeVersion(options.currentVersion)
    };
  }

  getState(): UpdateState {
    return { ...this.state };
  }

  private emit(patch: Partial<UpdateState>): UpdateState {
    this.state = { ...this.state, ...patch };
    const snapshot = this.getState();
    this.onStateChange?.(snapshot);
    return snapshot;
  }

  async checkForUpdates(silent = false): Promise<UpdateState> {
    if (this.state.status === "downloading" || this.state.status === "downloaded") {
      return this.getState();
    }
    this.emit({ status: "checking", error: undefined });
    try {
      const url = `${this.apiBaseUrl}/repos/${this.repo}/releases/latest`;
      const res = await fetch(url, {
        headers: {
          accept: "application/vnd.github+json",
          "user-agent": `NotulAgentic/${this.state.currentVersion}`
        }
      });
      if (!res.ok) {
        throw new Error(`GitHub API HTTP ${res.status}`);
      }
      const release = (await res.json()) as GithubLatestRelease;
      const latestVersion = normalizeVersion(release.tag_name ?? "");
      const asset = selectPlatformAsset(release.assets ?? []);

      if (asset && compareSemver(latestVersion, this.state.currentVersion) > 0) {
        return this.emit({
          status: "available",
          latestVersion,
          releaseUrl: release.html_url,
          releaseNotes: release.body ?? "",
          downloadUrl: asset.browser_download_url,
          totalBytes: asset.size,
          downloadedBytes: 0,
          progress: 0,
          error: undefined
        });
      }

      return this.emit({
        status: "not-available",
        latestVersion: latestVersion || this.state.currentVersion,
        releaseUrl: release.html_url,
        error: undefined
      });
    } catch (err) {
      if (silent) {
        return this.emit({ status: "idle", error: undefined });
      }
      return this.emit({
        status: "error",
        error: err instanceof Error ? err.message : String(err)
      });
    }
  }

  async downloadUpdate(): Promise<UpdateState> {
    if (this.activeDownload) return this.activeDownload;
    if (!this.state.downloadUrl || !this.state.latestVersion) {
      return this.emit({
        status: "error",
        error: "Tidak ada paket pembaruan yang tersedia untuk diunduh."
      });
    }

    const downloadUrl = this.state.downloadUrl;
    const targetVersion = this.state.latestVersion;
    const expectedBytes = this.state.totalBytes ?? 0;
    const ext =
      process.platform === "darwin"
        ? ".dmg"
        : process.platform === "linux"
          ? ".AppImage"
          : ".exe";
    const finalPath = path.join(this.downloadDir, `NotulAgentic-update-${targetVersion}${ext}`);
    const partPath = `${finalPath}.part`;

    this.activeDownload = (async () => {
      this.emit({
        status: "downloading",
        downloadedBytes: 0,
        progress: 0,
        error: undefined
      });

      try {
        if (existsSync(partPath)) {
          rmSync(partPath, { force: true });
        }
        const res = await fetch(downloadUrl, {
          headers: { "user-agent": `NotulAgentic/${this.state.currentVersion}` }
        });
        if (!res.ok || !res.body) {
          throw new Error(`Gagal mengunduh pembaruan (HTTP ${res.status})`);
        }
        const headerLen = Number.parseInt(res.headers.get("content-length") ?? "0", 10) || 0;
        const totalBytes = headerLen || expectedBytes;
        const out = createWriteStream(partPath);
        const reader = res.body.getReader();
        let downloadedBytes = 0;
        let lastEmitAt = 0;

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (!out.write(Buffer.from(value))) {
              await new Promise<void>((resolve) => out.once("drain", resolve));
            }
            downloadedBytes += value.byteLength;
            const now = Date.now();
            if (now - lastEmitAt >= 150) {
              lastEmitAt = now;
              const progress =
                totalBytes > 0 ? Math.min(99, Math.round((downloadedBytes / totalBytes) * 100)) : 0;
              this.emit({
                status: "downloading",
                totalBytes,
                downloadedBytes,
                progress
              });
            }
          }
          await new Promise<void>((resolve, reject) => {
            out.end((err?: Error | null) => (err ? reject(err) : resolve()));
          });
        } catch (streamErr) {
          out.destroy();
          rmSync(partPath, { force: true });
          throw streamErr;
        }

        const actualSize = statSync(partPath).size;
        if (totalBytes > 0 && actualSize !== totalBytes) {
          rmSync(partPath, { force: true });
          throw new Error(`Ukuran file unduhan tidak cocok (${actualSize} vs ${totalBytes} byte).`);
        }

        if (existsSync(finalPath)) {
          rmSync(finalPath, { force: true });
        }
        renameSync(partPath, finalPath);

        return this.emit({
          status: "downloaded",
          totalBytes: actualSize,
          downloadedBytes: actualSize,
          progress: 100,
          downloadedPath: finalPath,
          error: undefined
        });
      } catch (err) {
        return this.emit({
          status: "error",
          error: err instanceof Error ? err.message : String(err)
        });
      } finally {
        this.activeDownload = null;
      }
    })();

    return this.activeDownload;
  }

  launchDownloadedInstaller(relaunchExePath: string): void {
    const installerPath = this.state.downloadedPath;
    if (!installerPath || !existsSync(installerPath)) {
      throw new Error("File installer pembaruan tidak ditemukan.");
    }

    if (process.platform === "win32") {
      const esc = (p: string) => p.replace(/'/g, "''");
      const psScript = [
        "Start-Sleep -Seconds 1",
        `Start-Process -FilePath '${esc(installerPath)}' -ArgumentList '/S' -Wait`,
        `if (Test-Path '${esc(relaunchExePath)}') { Start-Process -FilePath '${esc(relaunchExePath)}' }`
      ].join("; ");

      const child = spawn(
        "powershell.exe",
        ["-NoProfile", "-WindowStyle", "Hidden", "-Command", psScript],
        {
          detached: true,
          stdio: "ignore",
          windowsHide: true
        }
      );
      child.unref();
      return;
    }

    if (process.platform === "darwin") {
      const child = spawn("open", [installerPath], { detached: true, stdio: "ignore" });
      child.unref();
      return;
    }

    chmodSync(installerPath, 0o755);
    const child = spawn(installerPath, [], { detached: true, stdio: "ignore" });
    child.unref();
  }
}
