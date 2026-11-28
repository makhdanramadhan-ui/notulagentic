import { contextBridge, ipcRenderer } from "electron";
import type { RuntimeStatus, SpikeHelloResponse } from "@notulagentic/shared";

export interface NotulAgenticApi {
  getStatus: () => Promise<RuntimeStatus>;
  onStatus: (listener: (status: RuntimeStatus) => void) => () => void;
  retryStartup: () => Promise<RuntimeStatus>;
  runHelloSpike: (message: string) => Promise<SpikeHelloResponse>;
  openN8nEditor: () => Promise<boolean>;
}

const api: NotulAgenticApi = {
  getStatus: () => ipcRenderer.invoke("runtime:status"),
  onStatus: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, status: RuntimeStatus) => listener(status);
    ipcRenderer.on("runtime:status", wrapped);
    return () => {
      ipcRenderer.removeListener("runtime:status", wrapped);
    };
  },
  retryStartup: () => ipcRenderer.invoke("runtime:retry"),
  runHelloSpike: (message) => ipcRenderer.invoke("spike:hello", message),
  openN8nEditor: () => ipcRenderer.invoke("n8n:open-editor")
};

contextBridge.exposeInMainWorld("notulagentic", api);
