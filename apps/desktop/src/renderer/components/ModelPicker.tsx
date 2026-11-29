import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  effortLevelsForModel,
  type ModelChoice,
  type ProviderModel,
  type ProviderProfile,
  type ReasoningEffort
} from "@notulagentic/shared";
import { useText } from "../i18n/useText";
import { errorText } from "../lib/errorText";
import { NeuButton } from "./ui/Primitives";
import { ComboInput, Select, type SelectOption } from "./ui/Select";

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

const DEFAULT_EFFORT = "default";
const NO_PROVIDER = "";

type EffortValue = ReasoningEffort | typeof DEFAULT_EFFORT;

export function modelOptions(models: ProviderModel[]): SelectOption[] {
  return models.map((m) => ({
    value: m.id,
    label: m.id,
    hint: m.contextWindow ? formatTokens(m.contextWindow) : undefined
  }));
}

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
  model,
  value,
  onChange,
  disabled = false
}: {
  model: string;
  value: ReasoningEffort | undefined;
  onChange: (next: ReasoningEffort | undefined) => void;
  disabled?: boolean;
}) {
  const tr = useText();
  const levels = effortLevelsForModel(model);
  const supported = levels.length > 0;

  useEffect(() => {
    if (value && !levels.includes(value)) onChange(undefined);
  }, [levels, value, onChange]);

  return (
    <Select<EffortValue>
      value={value ?? DEFAULT_EFFORT}
      disabled={disabled || !supported}
      onChange={(next) => onChange(next === DEFAULT_EFFORT ? undefined : next)}
      options={[
        {
          value: DEFAULT_EFFORT,
          label: supported
            ? tr("Bawaan model", "Model default")
            : tr("Tidak didukung model ini", "Not supported by this model")
        },
        ...levels.map((level) => ({ value: level, label: level }))
      ]}
    />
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
  const profile = providers.find((p) => p.id === value?.profileId);
  const { models, loading, error, reload } = useModelCatalog(profile?.id);
  const known = models.find((m) => m.id === value?.model);
  const setEffort = useCallback(
    (effort: ReasoningEffort | undefined) => {
      if (value) onChange({ ...value, effort });
    },
    [value, onChange]
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,0.8fr)] gap-2.5">
      <label className="flex flex-col gap-1 text-[12px]" style={{ color: "var(--text-3)" }}>
        {tr("Provider", "Provider")}
        <Select
          value={value?.profileId ?? NO_PROVIDER}
          onChange={(id) => {
            const next = providers.find((p) => p.id === id);
            onChange(
              next
                ? { profileId: next.id, model: next.defaultModel, effort: next.defaultEffort }
                : null
            );
          }}
          options={[
            ...(allowNone || !value
              ? [{ value: NO_PROVIDER, label: tr("Tanpa LLM", "Without LLM") }]
              : []),
            ...providers.map((p) => ({ value: p.id, label: p.label, hint: p.defaultModel }))
          ]}
        />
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
          <ComboInput
            disabled={!profile}
            value={value?.model ?? ""}
            onChange={(model) => value && onChange({ ...value, model })}
            options={modelOptions(models)}
            placeholder={tr("Ketik atau pilih model", "Type or pick a model")}
            mono
          />
          <NeuButton
            aria-label={tr("Muat ulang daftar model", "Reload model list")}
            disabled={!profile || loading}
            onClick={() => void reload()}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </NeuButton>
        </div>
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
          model={value?.model ?? ""}
          value={value?.effort}
          onChange={setEffort}
          disabled={!profile}
        />
      </label>
    </div>
  );
}
