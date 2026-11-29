import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import type { ModelAssignments, ProviderProfile } from "@notulagentic/shared";
import { ModelPicker } from "../../components/ModelPicker";
import { GlassPanel, NeuButton } from "../../components/ui/Primitives";
import { useText } from "../../i18n/useText";
import { errorText } from "../../lib/errorText";
import { useUiStore } from "../../store/uiStore";

const KINDS = ["document", "data", "meeting", "chat"] as const;

export function AssignmentsPanel({ providers }: { providers: ProviderProfile[] }) {
  const tr = useText();
  const pushToast = useUiStore((s) => s.pushToast);
  const setScreen = useUiStore((s) => s.setScreen);
  const [assignments, setAssignments] = useState<ModelAssignments | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void window.notulagentic.getModelAssignments().then(setAssignments);
  }, []);

  const labels: Record<(typeof KINDS)[number], { title: string; hint: string }> = {
    document: {
      title: tr("Workflow Dokumen", "Document workflow"),
      hint: tr("PDF, DOCX, PPTX, TXT, MD", "PDF, DOCX, PPTX, TXT, MD")
    },
    data: {
      title: tr("Workflow Data", "Data workflow"),
      hint: tr(
        "XLSX, CSV. Angka tetap dihitung kode; LLM hanya menjelaskan.",
        "XLSX, CSV. Numbers are still computed by code; the LLM only explains them."
      )
    },
    meeting: {
      title: tr("Workflow Rapat", "Meeting workflow"),
      hint: tr("Rekaman dan transkrip rapat", "Meeting recordings and transcripts")
    },
    chat: {
      title: tr("Workflow Chat", "Chat workflow"),
      hint: tr("Ekspor chat WhatsApp", "WhatsApp chat exports")
    }
  };

  async function save() {
    if (!assignments) return;
    setSaving(true);
    try {
      setAssignments(await window.notulagentic.setModelAssignments(assignments));
      pushToast("success", tr("Model per workflow tersimpan.", "Per-workflow models saved."));
    } catch (err) {
      pushToast("error", errorText(err));
    } finally {
      setSaving(false);
    }
  }

  if (!assignments) return null;

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-[14px]" style={{ color: "var(--text-2)" }}>
        {tr(
          "Pilih model bawaan untuk tiap jenis file. Model ini otomatis terpilih saat Anda memproses file, dan masih bisa diganti per file. Model untuk routine Automation diatur di masing-masing routine.",
          "Choose a default model for each file type. It is preselected when you process a file and can still be changed per file. Automation routines have their own model setting in each routine."
        )}
      </p>
      {providers.length === 0 ? (
        <GlassPanel className="p-5 text-[14px]">
          {tr(
            "Sambungkan provider dulu di tab Provider.",
            "Connect a provider first in the Provider tab."
          )}
        </GlassPanel>
      ) : null}
      {KINDS.map((kind) => (
        <GlassPanel key={kind} className="p-5 flex flex-col gap-3">
          <div>
            <h2 className="text-[15px] font-semibold m-0">{labels[kind].title}</h2>
            <p className="m-0 text-[12px]" style={{ color: "var(--text-3)" }}>
              {labels[kind].hint}
            </p>
          </div>
          <ModelPicker
            providers={providers}
            value={assignments[kind]}
            allowNone
            onChange={(next) => setAssignments({ ...assignments, [kind]: next })}
          />
        </GlassPanel>
      ))}
      <div className="flex flex-wrap justify-between gap-2">
        <NeuButton onClick={() => setScreen("automation")}>
          {tr("Atur model routine", "Set routine models")}
        </NeuButton>
        <NeuButton variant="primary" disabled={saving} onClick={() => void save()}>
          <Save className="w-4 h-4" /> {tr("Simpan", "Save")}
        </NeuButton>
      </div>
    </div>
  );
}
