/// <reference types="vite/client" />
import type {
  CliAgent,
  CliAgentStatus,
  AllowedFolder,
  BuilderResponse,
  ChatSession,
  ChatSessionDetail,
  CreateChatSession,
  ModelAssignments,
  ProviderModel,
  Skill,
  SkillInput,
  UpdateChatSession,
  ConnectionRecord,
  CreateJobRequest,
  JobEvent,
  JobRecord,
  MissedRunItem,
  PermissionEntry,
  PresetId,
  ProviderProfile,
  Result,
  RoutineMessage,
  RoutinePlan,
  RoutineRecord,
  RoutineRunRecord,
  RuntimeStatus,
  SpikeHelloResponse,
  ValidationIssue,
  VerifiedRecipient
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
  category: "local" | "router" | "free_tier" | "paid" | "custom";
  baseUrl: string;
  defaultModel: string;
  defaultContextWindow: number;
  supportsJsonMode: boolean;
  supportsTranscription: boolean;
  docsUrl: string;
  note?: string;
  cliAgent?: CliAgent;
}

interface NotulAgenticApi {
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
  getLlmPresets: () => Promise<ProviderPresetInfo[]>;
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
  getRoutinesCatalog: () => Promise<{
    ok: true;
    blocks: Array<{
      id: string;
      kind: string;
      title: string;
      titleEn: string;
      description: string;
      input: string | null;
      output: string | null;
      requiresLlm: boolean;
    }>;
    emailPresets: Record<
      string,
      { label: string; imapHost: string; imapPort: number; smtpHost: string; smtpPort: number; note: string }
    >;
  }>;
  listRoutines: () => Promise<RoutineRecord[]>;
  getRoutine: (id: string) => Promise<{
    ok: true;
    routine: RoutineRecord;
    runs: RoutineRunRecord[];
    messages: RoutineMessage[];
    permissions: PermissionEntry[];
  }>;
  createRoutine: (payload: {
    plan: RoutinePlan;
    builderProfileId?: string;
    allowInvalidDraft?: boolean;
  }) => Promise<{ ok: boolean; routine?: RoutineRecord; issues?: ValidationIssue[] }>;
  updateRoutine: (
    id: string,
    payload: { plan?: RoutinePlan; builderProfileId?: string | null }
  ) => Promise<{ ok: true; routine: RoutineRecord }>;
  deleteRoutine: (id: string) => Promise<boolean>;
  validateRoutine: (
    plan: unknown
  ) => Promise<{ ok: true; valid: boolean; plan?: RoutinePlan; issues: ValidationIssue[] }>;
  runRoutineBuilder: (payload: {
    routineId?: string;
    message: string;
    profileId?: string;
    timezone?: string;
  }) => Promise<{
    ok: boolean;
    response: BuilderResponse;
    attempts: number;
    validationIssues?: ValidationIssue[];
    diff?: { added: string[]; changed: string[]; removed: string[] };
    lastDraftPlan?: unknown;
  }>;
  dryRunRoutine: (id: string) => Promise<{ ok: true; run: RoutineRunRecord }>;
  runRoutineNow: (
    id: string,
    payload?: { triggerKind?: "manual" | "catchup"; scheduledFor?: string }
  ) => Promise<{ ok: true; run: RoutineRunRecord }>;
  activateRoutine: (id: string) => Promise<{ ok: true; routine: RoutineRecord; workflowId: string }>;
  pauseRoutine: (id: string) => Promise<{ ok: true; routine: RoutineRecord }>;
  listMissedRuns: () => Promise<MissedRunItem[]>;
  clearRoutineMessages: (id: string) => Promise<boolean>;
  listConnections: () => Promise<{
    ok: true;
    connections: ConnectionRecord[];
    allowedFolders: AllowedFolder[];
    verifiedRecipients: VerifiedRecipient[];
  }>;
  saveConnection: (payload: {
    id?: string;
    kind: "email" | "telegram" | "folder";
    label: string;
    config: Record<string, unknown>;
    secret?: string;
  }) => Promise<ConnectionRecord>;
  deleteConnection: (id: string) => Promise<boolean>;
  testConnection: (id: string) => Promise<{ ok: boolean; detail: string; extra?: Record<string, unknown> }>;
  discoverTelegramChats: (
    id: string
  ) => Promise<{ ok: boolean; chats: Array<{ chatId: string; title: string; type: string }> }>;
  requestEmailRecipientCode: (payload: { connectionId: string; address: string }) => Promise<{ ok: boolean }>;
  confirmEmailRecipientCode: (payload: {
    connectionId: string;
    address: string;
    code: string;
    displayName?: string;
  }) => Promise<{ ok: boolean; recipient: VerifiedRecipient }>;
  addTelegramRecipient: (payload: {
    connectionId: string;
    chatId: string;
    displayName?: string;
  }) => Promise<{ ok: boolean; recipient: VerifiedRecipient }>;
}

declare global {
  interface Window {
    notulagentic: NotulAgenticApi;
  }
}

export {};
