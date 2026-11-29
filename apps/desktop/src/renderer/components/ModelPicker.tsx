import { useCallback, useEffect, useId, useState } from "react";
import { RefreshCw } from "lucide-react";
import type {
  ModelChoice,
  ProviderModel,
  ProviderProfile,
  ReasoningEffort
} from "@notulagentic/shared";
import { useText } from "../i18n/useText";
import { errorText } from "../lib/errorText";
import { NeuButton } from "./ui/Primitives";

const catalogCache = new Map<string, Promise<ProviderModel[]>>();

export function loadModelCatalog(profileId: string, refresh = false): Promise<ProviderModel[]> {
  if (refresh) catalogCache.delete(profileId);
  let pending = catalogCache.get(profileId);
  if (!pending) {
    pending = window.notulagentic.listProviderModels({ profileId });
    pending.catch(() => catalogCache.delete(profileId));
    catalogCache.set(profileId, pending);
  }
  return pending;
}

export const EFFORT_LEVELS: ReasoningEffort[] = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh"
];

export function formatTokens(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value % 1_000_000 === 0 ? 0 : 1)}M`;
  if (value >= 1000) return `${Math.round(value / 1000)}K`;
  return String(value);
}

export function useModelCatalog(profileId: string | undefined) {
  const [models, setModels] = useState<ProviderModel[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (refresh: boolean) => {
      if (!profileId) return;
      setLoading(true);
      setError(null);
      try {
        setModels(await loadModelCatalog(profileId, refresh));
      } catch (err) {
        setModels([]);
        setError(errorText(err));
      } finally {
        setLoading(false);
      }
    },
    [profileId]
  );

  useEffect(() => {
    setModels([]);
    void load(false);
  }, [load]);

  return { models, loading, error, reload: () => load(true) };
}

export function EffortSelect({
  value,
  onChange,
  className = ""
}: {
  value: ReasoningEffort | undefined;
  onChange: (next: ReasoningEffort | undefined) => void;
  className?: string;
}) {
  const tr = useText();
  return (
    <select
      value={value ?? ""}
      onChange={(e) => onChange((e.target.value || undefined) as ReasoningEffort | undefined)}
      className={`neu-inset px-3 py-2 min-h-[40px] text-[14px] ${className}`}
    >
      <option value="">{tr("Bawaan model", "Model default")}</option>
      {EFFORT_LEVELS.map((level) => (
        <option key={level} value={level}>
          {level}
        </option>
      ))}
    </select>
  );
}

export function ModelPicker({
  providers,
  value,
  onChange,
  allowNone = false
}: {
  providers: ProviderProfile[];
  value: ModelChoice | null;
  onChange: (next: ModelChoice | null) => void;
  allowNone?: boolean;
}) {
  const tr = useText();
  const listId = useId();
  const profile = providers.find((p) => p.id === value?.profileId);
  const { models, loading, error, reload } = useModelCatalog(profile?.id);
  const known = models.find((m) => m.id === value?.model);

  return (
    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,0.8fr)] gap-2.5">
      <label className="flex flex-col gap-1 text-[12px]" style={{ color: "var(--text-3)" }}>
        {tr("Provider", "Provider")}
        <select
          value={value?.profileId ?? ""}
          onChange={(e) => {
            const next = providers.find((p) => p.id === e.target.value);
            onChange(
              next
                ? { profileId: next.id, model: next.defaultModel, effort: next.defaultEffort }
                : null
            );
          }}
          className="neu-inset px-3 py-2 min-h-[40px] text-[14px]"
          style={{ color: "var(--text)" }}
        >
          {allowNone || !value ? <option value="">{tr("Tanpa LLM", "Without LLM")}</option> : null}
          {providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-[12px]" style={{ color: "var(--text-3)" }}>
        <span className="flex items-center justify-between gap-2">
          {tr("Model", "Model")}
          <span>
            {loading
              ? tr("Memuat daftar model…", "Loading models…")
              : profile && !error
                ? tr(`${models.length} model tersedia`, `${models.length} models available`)
                : ""}
          </span>
        </span>
        <div className="flex gap-1.5">
          <input
            list={listId}
            disabled={!profile}
            value={value?.model ?? ""}
            onChange={(e) => value && onChange({ ...value, model: e.target.value })}
            placeholder={tr("Ketik atau pilih model", "Type or pick a model")}
            className="neu-inset px-3 py-2 min-h-[40px] flex-1 min-w-0 font-mono-num text-[13px]"
            style={{ color: "var(--text)" }}
          />
          <NeuButton
            aria-label={tr("Muat ulang daftar model", "Reload model list")}
            disabled={!profile || loading}
            onClick={() => void reload()}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </NeuButton>
        </div>
        <datalist id={listId}>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.contextWindow ? `${formatTokens(m.contextWindow)} context` : undefined}
            </option>
          ))}
        </datalist>
        {error ? (
          <span style={{ color: "var(--danger)" }}>{error}</span>
        ) : known?.contextWindow ? (
          <span>
            {tr(
              `Context ${formatTokens(known.contextWindow)} token`,
              `${formatTokens(known.contextWindow)} token context`
            )}
          </span>
        ) : null}
      </label>

      <label className="flex flex-col gap-1 text-[12px]" style={{ color: "var(--text-3)" }}>
        {tr("Effort (reasoning)", "Reasoning effort")}
        <EffortSelect
          value={value?.effort}
          onChange={(effort) => value && onChange({ ...value, effort })}
          className={!profile ? "opacity-50 pointer-events-none" : ""}
        />
      </label>
    </div>
  );
}
