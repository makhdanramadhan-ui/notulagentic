import { contextBridge, ipcRenderer, webUtils } from "electron";
import type {
  CliAgent,
  CliAgentStatus,
  ChatSession,
  ChatSessionDetail,
  CreateChatSession,
  CreateJobRequest,
  JobEvent,
  JobRecord,
  ModelAssignments,
  PresetId,
  ProviderModel,
  ProviderProfile,
  Skill,
  SkillInput,
  UpdateChatSession,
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

export interface NotulAgenticApi {
  getStatus: () => Promise<RuntimeStatus>;
  onStatus: (listener: (status: RuntimeStatus) => void) => () => void;
  retryStartup: () => Promise<RuntimeStatus>;
  runHelloSpike: (message: string) => Promise<SpikeHelloResponse>;
  openN8nEditor: () => Promise<boolean>;
  openFileDialog: () => Promise<string | null>;
  getPathForFile: (file: File) => string;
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
  getLlmPresets: () => Promise<unknown[]>;
  detectLocalLlm: () => Promise<{
    ollama: { available: boolean; models: string[] };
    lmstudio: { available: boolean; models: string[] };
  }>;
  listProviderModels: (payload: {
    baseUrl?: string;
    apiKeyRef?: string;
    apiKey?: string;
    preset?: PresetId;
    profileId?: string;
    cliAgent?: CliAgent;
  }) => Promise<ProviderModel[]>;
  getCliStatus: (agent: CliAgent) => Promise<CliAgentStatus>;
  openCliLogin: (agent: CliAgent) => Promise<void>;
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
  listChatSessions: () => Promise<ChatSession[]>;
  createChatSession: (payload: CreateChatSession) => Promise<ChatSessionDetail>;
  getChatSession: (id: string) => Promise<ChatSessionDetail>;
  updateChatSession: (id: string, patch: UpdateChatSession) => Promise<ChatSessionDetail>;
  deleteChatSession: (id: string) => Promise<boolean>;
  sendChatMessage: (id: string, content: string) => Promise<ChatSessionDetail>;
  compactChatSession: (id: string) => Promise<ChatSessionDetail>;
  listSkills: () => Promise<Skill[]>;
  saveSkill: (id: string | null, input: SkillInput) => Promise<Skill>;
  deleteSkill: (id: string) => Promise<boolean>;
  getModelAssignments: () => Promise<ModelAssignments>;
  setModelAssignments: (assignments: ModelAssignments) => Promise<ModelAssignments>;
  getSetting: <T = unknown>(key: string) => Promise<T | null>;
  setSetting: (key: string, value: unknown) => Promise<boolean>;
  getUpdateState: () => Promise<UpdateState>;
  onUpdateState: (listener: (state: UpdateState) => void) => () => void;
  checkForUpdates: () => Promise<UpdateState>;
  downloadUpdate: () => Promise<UpdateState>;
  installUpdate: () => Promise<boolean>;
  openFolderDialog: () => Promise<string | null>;
  getLoginItem: () => Promise<boolean>;
  setTitleBarTheme: (theme: "light" | "dark") => Promise<void>;
  setLoginItem: (enabled: boolean) => Promise<boolean>;
  getRoutinesCatalog: () => Promise<unknown>;
  listRoutines: () => Promise<unknown[]>;
  getRoutine: (id: string) => Promise<unknown>;
  createRoutine: (payload: unknown) => Promise<unknown>;
  updateRoutine: (id: string, payload: unknown) => Promise<unknown>;
  deleteRoutine: (id: string) => Promise<boolean>;
  validateRoutine: (plan: unknown) => Promise<unknown>;
  runRoutineBuilder: (payload: unknown) => Promise<unknown>;
  dryRunRoutine: (id: string) => Promise<unknown>;
  runRoutineNow: (id: string, payload?: unknown) => Promise<unknown>;
  activateRoutine: (id: string) => Promise<unknown>;
  pauseRoutine: (id: string) => Promise<unknown>;
  listMissedRuns: () => Promise<unknown[]>;
  clearRoutineMessages: (id: string) => Promise<boolean>;
  listConnections: () => Promise<unknown>;
  saveConnection: (payload: {
    id?: string;
    kind: string;
    label: string;
    config: Record<string, unknown>;
    secret?: string;
  }) => Promise<unknown>;
  deleteConnection: (id: string) => Promise<boolean>;
  testConnection: (id: string) => Promise<{ ok: boolean; detail: string; extra?: Record<string, unknown> }>;
  discoverTelegramChats: (id: string) => Promise<{ ok: boolean; chats: Array<{ chatId: string; title: string; type: string }> }>;
  requestEmailRecipientCode: (payload: { connectionId: string; address: string }) => Promise<unknown>;
  confirmEmailRecipientCode: (payload: { connectionId: string; address: string; code: string; displayName?: string }) => Promise<unknown>;
  addTelegramRecipient: (payload: { connectionId: string; chatId: string; displayName?: string }) => Promise<unknown>;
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
  getPathForFile: (file) => webUtils.getPathForFile(file),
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
  },
  getLlmPresets: () => ipcRenderer.invoke("llm:presets"),
  detectLocalLlm: () => ipcRenderer.invoke("llm:detect-local"),
  listProviderModels: (payload) => ipcRenderer.invoke("llm:list-models", payload),
  getCliStatus: (agent) => ipcRenderer.invoke("cli:status", agent),
  openCliLogin: (agent) => ipcRenderer.invoke("cli:login", agent),
  testLlmConnection: (payload) => ipcRenderer.invoke("llm:test", payload),
  listProviders: () => ipcRenderer.invoke("providers:list"),
  saveProvider: (payload) => ipcRenderer.invoke("providers:save", payload),
  deleteProvider: (id, apiKeyRef) => ipcRenderer.invoke("providers:delete", id, apiKeyRef),
  listChatSessions: () => ipcRenderer.invoke("chat:list"),
  createChatSession: (payload) => ipcRenderer.invoke("chat:create", payload),
  getChatSession: (id) => ipcRenderer.invoke("chat:get", id),
  updateChatSession: (id, patch) => ipcRenderer.invoke("chat:update", id, patch),
  deleteChatSession: (id) => ipcRenderer.invoke("chat:delete", id),
  sendChatMessage: (id, content) => ipcRenderer.invoke("chat:send", id, content),
  compactChatSession: (id) => ipcRenderer.invoke("chat:compact", id),
  listSkills: () => ipcRenderer.invoke("skills:list"),
  saveSkill: (id, input) => ipcRenderer.invoke("skills:save", id, input),
  deleteSkill: (id) => ipcRenderer.invoke("skills:delete", id),
  getModelAssignments: () => ipcRenderer.invoke("models:assignments-get"),
  setModelAssignments: (assignments) => ipcRenderer.invoke("models:assignments-set", assignments),
  getSetting: (key) => ipcRenderer.invoke("settings:get", key),
  setSetting: (key, value) => ipcRenderer.invoke("settings:set", key, value),
  getUpdateState: () => ipcRenderer.invoke("updater:state"),
  onUpdateState: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, state: UpdateState) => listener(state);
    ipcRenderer.on("updater:state", wrapped);
    return () => {
      ipcRenderer.removeListener("updater:state", wrapped);
    };
  },
  checkForUpdates: () => ipcRenderer.invoke("updater:check"),
  downloadUpdate: () => ipcRenderer.invoke("updater:download"),
  installUpdate: () => ipcRenderer.invoke("updater:install"),
  openFolderDialog: () => ipcRenderer.invoke("dialog:open-folder"),
  getLoginItem: () => ipcRenderer.invoke("app:login-item-get"),
  setTitleBarTheme: (theme) => ipcRenderer.invoke("window:title-bar-theme", theme),
  setLoginItem: (enabled) => ipcRenderer.invoke("app:login-item-set", enabled),
  getRoutinesCatalog: () => ipcRenderer.invoke("routines:catalog"),
  listRoutines: () => ipcRenderer.invoke("routines:list"),
  getRoutine: (id) => ipcRenderer.invoke("routines:get", id),
  createRoutine: (payload) => ipcRenderer.invoke("routines:create", payload),
  updateRoutine: (id, payload) => ipcRenderer.invoke("routines:update", id, payload),
  deleteRoutine: (id) => ipcRenderer.invoke("routines:delete", id),
  validateRoutine: (plan) => ipcRenderer.invoke("routines:validate", plan),
  runRoutineBuilder: (payload) => ipcRenderer.invoke("routines:builder", payload),
  dryRunRoutine: (id) => ipcRenderer.invoke("routines:dry-run", id),
  runRoutineNow: (id, payload) => ipcRenderer.invoke("routines:run-now", id, payload),
  activateRoutine: (id) => ipcRenderer.invoke("routines:activate", id),
  pauseRoutine: (id) => ipcRenderer.invoke("routines:pause", id),
  listMissedRuns: () => ipcRenderer.invoke("routines:missed"),
  clearRoutineMessages: (id) => ipcRenderer.invoke("routines:clear-messages", id),
  listConnections: () => ipcRenderer.invoke("connections:list"),
  saveConnection: (payload) => ipcRenderer.invoke("connections:save", payload),
  deleteConnection: (id) => ipcRenderer.invoke("connections:delete", id),
  testConnection: (id) => ipcRenderer.invoke("connections:test", id),
  discoverTelegramChats: (id) => ipcRenderer.invoke("connections:telegram-discover", id),
  requestEmailRecipientCode: (payload) => ipcRenderer.invoke("recipients:request-email-code", payload),
  confirmEmailRecipientCode: (payload) => ipcRenderer.invoke("recipients:confirm-email-code", payload),
  addTelegramRecipient: (payload) => ipcRenderer.invoke("recipients:add-telegram", payload)
};

contextBridge.exposeInMainWorld("notulagentic", api);
