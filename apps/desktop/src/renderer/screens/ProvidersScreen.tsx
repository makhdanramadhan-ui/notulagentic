import { useCallback, useEffect, useState } from "react";
import type { ProviderProfile, Skill } from "@notulagentic/shared";
import { NeuSegmented } from "../components/ui/Primitives";
import { useText } from "../i18n/useText";
import type { ProviderPresetInfo } from "../vite-env";
import { AssignmentsPanel } from "./providers/AssignmentsPanel";
import { ChatPanel } from "./providers/ChatPanel";
import { ProviderPanel } from "./providers/ProviderPanel";
import { SkillsPanel } from "./providers/SkillsPanel";

type Tab = "providers" | "assignments" | "chat" | "skills";

export function ProvidersScreen() {
  const tr = useText();
  const [tab, setTab] = useState<Tab>("providers");
  const [presets, setPresets] = useState<ProviderPresetInfo[]>([]);
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);

  const reload = useCallback(async () => {
    const [nextPresets, nextProviders, nextSkills] = await Promise.all([
      window.notulagentic.getLlmPresets(),
      window.notulagentic.listProviders(),
      window.notulagentic.listSkills()
    ]);
    setPresets(nextPresets);
    setProviders(nextProviders);
    setSkills(nextSkills);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-[22px] font-bold m-0">{tr("Konek Provider", "Connect Provider")}</h1>
        <p className="m-0 text-[14px]" style={{ color: "var(--text-2)" }}>
          {tr(
            "Sambungkan LLM, pilih model untuk tiap workflow, dan ngobrol dengan hasil ringkasan Anda.",
            "Connect LLMs, choose a model for each workflow, and chat with your summaries."
          )}
        </p>
      </div>

      <NeuSegmented
        ariaLabel={tr("Bagian Konek Provider", "Connect Provider sections")}
        value={tab}
        onChange={setTab}
        options={[
          { value: "providers", label: tr("Provider", "Providers") },
          { value: "assignments", label: tr("Model per workflow", "Model per workflow") },
          { value: "chat", label: tr("Chat & sesi", "Chat & sessions") },
          { value: "skills", label: "Skill" }
        ]}
      />

      {tab === "providers" ? (
        <ProviderPanel presets={presets} providers={providers} onChanged={reload} />
      ) : null}
      {tab === "assignments" ? <AssignmentsPanel providers={providers} /> : null}
      {tab === "chat" ? (
        <ChatPanel
          providers={providers}
          skills={skills}
          onOpenProviders={() => setTab("providers")}
        />
      ) : null}
      {tab === "skills" ? <SkillsPanel skills={skills} onChanged={reload} /> : null}
    </div>
  );
}
