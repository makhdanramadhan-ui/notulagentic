/// <reference types="vite/client" />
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
}

declare global {
  interface Window {
    notulagentic: NotulAgenticApi;
  }
}

export {};
