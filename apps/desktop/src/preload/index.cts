import { contextBridge, ipcRenderer } from "electron";
import type {
  CreateJobRequest,
  JobEvent,
  JobRecord,
  Result,
  RuntimeStatus,
  SpikeHelloResponse
} from "@notulagentic/shared";

export interface DetectedFileInfo {
  inputType: "document" | "data" | "meeting" | "chat";
  format: string;
  sizeBytes: number;
}

export interface NotulAgenticApi {
  getStatus: () => Promise<RuntimeStatus>;
  onStatus: (listener: (status: RuntimeStatus) => void) => () => void;
  retryStartup: () => Promise<RuntimeStatus>;
  runHelloSpike: (message: string) => Promise<SpikeHelloResponse>;
  openN8nEditor: () => Promise<boolean>;
  openFileDialog: () => Promise<string | null>;
  detectFile: (filePath: string) => Promise<DetectedFileInfo>;
  createJob: (payload: CreateJobRequest) => Promise<JobRecord>;
  listJobs: (filter?: {
    search?: string;
    inputType?: string;
    mode?: string;
    status?: string;
  }) => Promise<JobRecord[]>;
  getJob: (jobId: string) => Promise<{ job: JobRecord; result: Result | null }>;
  deleteJob: (jobId: string) => Promise<boolean>;
  deleteAllJobs: () => Promise<number>;
  cancelJob: (jobId: string) => Promise<JobRecord>;
  updateTask: (
    jobId: string,
    taskId: string,
    patch: { what?: string; who?: string; due?: string; done?: boolean }
  ) => Promise<unknown>;
  exportMarkdown: (
    jobId: string,
    saveToDisk?: boolean
  ) => Promise<{ text: string; savedPath?: string | null }>;
  exportDocx: (
    jobId: string,
    targetPath?: string
  ) => Promise<{ savedPath: string | null; sizeBytes?: number }>;
  copyToClipboard: (text: string) => Promise<boolean>;
  subscribeJob: (jobId: string) => Promise<boolean>;
  unsubscribeJob: (jobId: string) => Promise<boolean>;
  onJobEvent: (listener: (event: JobEvent) => void) => () => void;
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
  openN8nEditor: () => ipcRenderer.invoke("n8n:open-editor"),
  openFileDialog: () => ipcRenderer.invoke("dialog:open-file"),
  detectFile: (filePath) => ipcRenderer.invoke("file:detect", filePath),
  createJob: (payload) => ipcRenderer.invoke("jobs:create", payload),
  listJobs: (filter) => ipcRenderer.invoke("jobs:list", filter),
  getJob: (jobId) => ipcRenderer.invoke("jobs:get", jobId),
  deleteJob: (jobId) => ipcRenderer.invoke("jobs:delete", jobId),
  deleteAllJobs: () => ipcRenderer.invoke("jobs:delete-all"),
  cancelJob: (jobId) => ipcRenderer.invoke("jobs:cancel", jobId),
  updateTask: (jobId, taskId, patch) => ipcRenderer.invoke("jobs:update-task", jobId, taskId, patch),
  exportMarkdown: (jobId, saveToDisk) => ipcRenderer.invoke("jobs:export-markdown", jobId, saveToDisk),
  exportDocx: (jobId, targetPath) => ipcRenderer.invoke("jobs:export-docx", jobId, targetPath),
  copyToClipboard: (text) => ipcRenderer.invoke("clipboard:write", text),
  subscribeJob: (jobId) => ipcRenderer.invoke("jobs:subscribe", jobId),
  unsubscribeJob: (jobId) => ipcRenderer.invoke("jobs:unsubscribe", jobId),
  onJobEvent: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, ev: JobEvent) => listener(ev);
    ipcRenderer.on("job:event", wrapped);
    return () => {
      ipcRenderer.removeListener("job:event", wrapped);
    };
  }
};

contextBridge.exposeInMainWorld("notulagentic", api);
