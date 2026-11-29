import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { JobRecord, Result, RuntimeStatus, SourceRef } from "@notulagentic/shared";
import type { Lang } from "../i18n/useText";
import type { DetectedFileInfo } from "../vite-env";

export type Screen =
  | "home"
  | "ready"
  | "processing"
  | "result"
  | "history"
  | "compare"
  | "automation"
  | "workflow"
  | "providers"
  | "settings";

export interface ToastMessage {
  id: string;
  kind: "info" | "success" | "warning" | "error";
  text: string;
}

interface UiState {
  lang: Lang;
  theme: "light" | "dark";
  reducedTransparency: boolean;
  reducedMotion: boolean;
  onboarded: boolean;
  screen: Screen;
  runtime: RuntimeStatus;
  selectedFile: { filePath: string; fileName: string; detected: DetectedFileInfo } | null;
  activeJobId: string | null;
  activeJob: JobRecord | null;
  activeResult: Result | null;
  selectedSource: SourceRef | null;
  toasts: ToastMessage[];
  setLang: (lang: Lang) => void;
  setTheme: (theme: "light" | "dark") => void;
  setReducedTransparency: (val: boolean) => void;
  setReducedMotion: (val: boolean) => void;
  setOnboarded: (val: boolean) => void;
  setScreen: (screen: Screen) => void;
  setRuntime: (runtime: RuntimeStatus) => void;
  setSelectedFile: (
    file: { filePath: string; fileName: string; detected: DetectedFileInfo } | null
  ) => void;
  setActiveJob: (jobId: string | null, job?: JobRecord | null, result?: Result | null) => void;
  setSelectedSource: (ref: SourceRef | null) => void;
  pushToast: (kind: ToastMessage["kind"], text: string) => void;
  dismissToast: (id: string) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      lang: "id",
      theme: "light",
      reducedTransparency: false,
      reducedMotion: false,
      onboarded: false,
      screen: "home",
      runtime: { engine: "pending", n8n: "pending", workflow: "pending" },
      selectedFile: null,
      activeJobId: null,
      activeJob: null,
      activeResult: null,
      selectedSource: null,
      toasts: [],
      setLang: (lang) => set({ lang }),
      setTheme: (theme) => set({ theme }),
      setReducedTransparency: (reducedTransparency) => set({ reducedTransparency }),
      setReducedMotion: (reducedMotion) => set({ reducedMotion }),
      setOnboarded: (onboarded) => set({ onboarded }),
      setScreen: (screen) => set({ screen }),
      setRuntime: (runtime) => set({ runtime }),
      setSelectedFile: (selectedFile) => set({ selectedFile }),
      setActiveJob: (activeJobId, activeJob = null, activeResult = null) =>
        set({ activeJobId, activeJob, activeResult, selectedSource: null }),
      setSelectedSource: (selectedSource) => set({ selectedSource }),
      pushToast: (kind, text) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        set((s) => ({ toasts: [...s.toasts, { id, kind, text }] }));
        if (kind !== "error") {
          setTimeout(() => {
            set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
          }, 5000);
        }
      },
      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
    }),
    {
      name: "notulagentic-ui",
      partialize: (s) => ({
        lang: s.lang,
        theme: s.theme,
        reducedTransparency: s.reducedTransparency,
        reducedMotion: s.reducedMotion,
        onboarded: s.onboarded
      })
    }
  )
);
