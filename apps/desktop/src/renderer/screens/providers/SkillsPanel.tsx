import { useState } from "react";
import { Copy, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import type { Skill } from "@notulagentic/shared";
import { GlassPanel, NeuButton } from "../../components/ui/Primitives";
import { useText } from "../../i18n/useText";
import { errorText } from "../../lib/errorText";
import { useUiStore } from "../../store/uiStore";

const BUILTIN_TEXT_ID: Record<string, { name: string; description: string }> = {
  "skill-builtin-minutes": {
    name: "Notulen formal",
    description: "Notulen rapat formal dengan agenda, keputusan, dan tindak lanjut."
  },
  "skill-builtin-email": {
    name: "Email ringkas",
    description: "Email siap kirim, maksimal 150 kata."
  },
  "skill-builtin-tasks": {
    name: "Daftar tugas",
    description: "Checklist tugas lengkap dengan PIC dan tenggat."
  },
  "skill-builtin-plain": {
    name: "Jelaskan untuk awam",
    description: "Penjelasan untuk pembaca non-teknis."
  }
};

export function useSkillText(): (skill: Skill) => { name: string; description: string } {
  const lang = useUiStore((s) => s.lang);
  return (skill) => {
    const localized = lang === "id" && skill.builtin ? BUILTIN_TEXT_ID[skill.id] : undefined;
    return localized ?? { name: skill.name, description: skill.description };
  };
}

interface Draft {
  id: string | null;
  name: string;
  description: string;
  instructions: string;
}

export function SkillsPanel({
  skills,
  onChanged
}: {
  skills: Skill[];
  onChanged: () => Promise<void>;
}) {
  const tr = useText();
  const skillText = useSkillText();
  const pushToast = useUiStore((s) => s.pushToast);
  const [draft, setDraft] = useState<Draft | null>(null);

  async function save() {
    if (!draft) return;
    try {
      await window.notulagentic.saveSkill(draft.id, {
        name: draft.name,
        description: draft.description,
        instructions: draft.instructions
      });
      pushToast("success", tr(`Skill "${draft.name}" tersimpan.`, `Skill "${draft.name}" saved.`));
      setDraft(null);
      await onChanged();
    } catch (err) {
      pushToast("error", errorText(err));
    }
  }

  async function remove(skill: Skill) {
    await window.notulagentic.deleteSkill(skill.id);
    pushToast("success", tr(`Skill "${skill.name}" dihapus.`, `Skill "${skill.name}" deleted.`));
    await onChanged();
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-[14px]" style={{ color: "var(--text-2)" }}>
        {tr(
          "Skill adalah instruksi siap pakai yang ditambahkan ke chat. Aktifkan satu atau beberapa skill di sesi chat, misalnya agar jawaban selalu berbentuk notulen formal.",
          "A skill is a reusable instruction added to a chat. Turn on one or more skills in a chat session, for example to always answer as formal minutes."
        )}
      </p>

      {draft ? (
        <GlassPanel className="p-5 flex flex-col gap-3">
          <h2 className="text-[16px] font-semibold m-0">
            {draft.id ? tr("Ubah skill", "Edit skill") : tr("Skill baru", "New skill")}
          </h2>
          <label className="flex flex-col gap-1 text-[13px]">
            {tr("Nama", "Name")}
            <input
              value={draft.name}
              maxLength={80}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="neu-inset px-3 py-2 min-h-[40px]"
            />
          </label>
          <label className="flex flex-col gap-1 text-[13px]">
            {tr("Deskripsi singkat", "Short description")}
            <input
              value={draft.description}
              maxLength={240}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              className="neu-inset px-3 py-2 min-h-[40px]"
            />
          </label>
          <label className="flex flex-col gap-1 text-[13px]">
            {tr("Instruksi untuk model", "Instructions for the model")}
            <textarea
              value={draft.instructions}
              rows={7}
              maxLength={8000}
              onChange={(e) => setDraft({ ...draft, instructions: e.target.value })}
              placeholder={tr(
                "Contoh: Jawab dalam bentuk tabel dengan kolom Tugas, PIC, Tenggat.",
                "Example: Answer as a table with columns Task, Owner, Deadline."
              )}
              className="neu-inset px-3 py-2 text-[14px] resize-y"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <NeuButton
              variant="primary"
              disabled={!draft.name.trim() || !draft.instructions.trim()}
              onClick={() => void save()}
            >
              <Save className="w-4 h-4" /> {tr("Simpan skill", "Save skill")}
            </NeuButton>
            <NeuButton onClick={() => setDraft(null)}>
              <X className="w-4 h-4" /> {tr("Batal", "Cancel")}
            </NeuButton>
          </div>
        </GlassPanel>
      ) : (
        <div>
          <NeuButton
            variant="primary"
            onClick={() => setDraft({ id: null, name: "", description: "", instructions: "" })}
          >
            <Plus className="w-4 h-4" /> {tr("Buat skill", "Create skill")}
          </NeuButton>
        </div>
      )}

      <ul className="list-none p-0 m-0 grid grid-cols-1 lg:grid-cols-2 gap-3">
        {skills.map((skill) => (
          <li key={skill.id}>
            <GlassPanel className="p-4 h-full flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-[14px]">{skillText(skill).name}</div>
                  <div className="text-[12px]" style={{ color: "var(--text-3)" }}>
                    {skill.builtin ? tr("Bawaan", "Built-in") : tr("Buatan Anda", "Yours")}
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <NeuButton
                    aria-label={tr("Duplikat", "Duplicate")}
                    onClick={() =>
                      setDraft({
                        id: null,
                        name: `${skillText(skill).name} (copy)`,
                        description: skill.description,
                        instructions: skill.instructions
                      })
                    }
                  >
                    <Copy className="w-4 h-4" />
                  </NeuButton>
                  {skill.builtin ? null : (
                    <>
                      <NeuButton
                        aria-label={tr("Ubah", "Edit")}
                        onClick={() =>
                          setDraft({
                            id: skill.id,
                            name: skill.name,
                            description: skill.description,
                            instructions: skill.instructions
                          })
                        }
                      >
                        <Pencil className="w-4 h-4" />
                      </NeuButton>
                      <NeuButton
                        aria-label={tr("Hapus", "Delete")}
                        onClick={() => void remove(skill)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </NeuButton>
                    </>
                  )}
                </div>
              </div>
              {skillText(skill).description ? (
                <p className="m-0 text-[13px]" style={{ color: "var(--text-2)" }}>
                  {skillText(skill).description}
                </p>
              ) : null}
              <p
                className="m-0 text-[12px] whitespace-pre-wrap line-clamp-4"
                style={{ color: "var(--text-3)" }}
              >
                {skill.instructions}
              </p>
            </GlassPanel>
          </li>
        ))}
      </ul>
    </div>
  );
}
