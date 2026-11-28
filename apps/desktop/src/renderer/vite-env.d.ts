/// <reference types="vite/client" />
import type { RuntimeStatus, SpikeHelloResponse } from "@notulagentic/shared";

interface NotulAgenticApi {
  getStatus: () => Promise<RuntimeStatus>;
  onStatus: (listener: (status: RuntimeStatus) => void) => () => void;
  retryStartup: () => Promise<RuntimeStatus>;
  runHelloSpike: (message: string) => Promise<SpikeHelloResponse>;
  openN8nEditor: () => Promise<boolean>;
}

declare global {
  interface Window {
    notulagentic: NotulAgenticApi;
  }
}

export {};
