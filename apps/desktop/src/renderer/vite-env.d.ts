/// <reference types="vite/client" />
import type {
  CreateJobRequest,
  JobEvent,
  JobRecord,
  PresetId,
  ProviderProfile,
  Result,
  RuntimeStatus,
  SpikeHelloResponse
} from "@notulagentic/shared";

export interface DetectedFileInfo {
  inputType: "document" | "data" | "meeting" | "chat";
  format: string;
  sizeBytes: number;
}

export interface UpdateState {
  status:
    | "idle"
    | "checking"
    | "available"
    | "not-available"
    | "downloading"
    | "downloaded"
    | "error";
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

export interface ProviderPresetInfo {
  id: PresetId;
  label: string;
  category: "local" | "free_tier" | "paid" | "custom";
  baseUrl: string;
  defaultModel: string;
  defaultContextWindow: number;
  supportsJsonMode: boolean;
  supportsTranscription: boolean;
  docsUrl: string;
  note?: string;
}

interface NotulAgenticApi {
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
  getLlmPresets: () => Promise<ProviderPresetInfo[]>;
  detectLocalLlm: () => Promise<{
    ollama: { available: boolean; models: string[] };
    lmstudio: { available: boolean; models: string[] };
  }>;
  listProviderModels: (payload: {
    baseUrl: string;
    apiKeyRef?: string;
    apiKey?: string;
  }) => Promise<string[]>;
  testLlmConnection: (payload: {
    profile: ProviderProfile;
    apiKey?: string;
  }) => Promise<{ latencyMs: number; reply: string }>;
  listProviders: () => Promise<ProviderProfile[]>;
  saveProvider: (payload: {
    profile: ProviderProfile;
    apiKey?: string;
  }) => Promise<ProviderProfile>;
  deleteProvider: (id: string, apiKeyRef?: string) => Promise<boolean>;
  getSetting: <T = unknown>(key: string) => Promise<T | null>;
  setSetting: (key: string, value: unknown) => Promise<boolean>;
  getUpdateState: () => Promise<UpdateState>;
  onUpdateState: (listener: (state: UpdateState) => void) => () => void;
  checkForUpdates: () => Promise<UpdateState>;
  downloadUpdate: () => Promise<UpdateState>;
  installUpdate: () => Promise<boolean>;
}

declare global {
  interface Window {
    notulagentic: NotulAgenticApi;
  }
}

export {};
