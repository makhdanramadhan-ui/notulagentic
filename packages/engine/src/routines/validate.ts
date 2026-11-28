import {
  getBlockDefinition,
  isPortCompatible,
  RoutinePlanSchema,
  type AllowedFolder,
  type BlockInstance,
  type ConnectionRecord,
  type PortType,
  type ProviderProfile,
  type RoutinePlan,
  type ValidationIssue,
  type VerifiedRecipient
} from "@notulagentic/shared";
import { isValidTimezone } from "./timeRange.js";

export interface ValidationContext {
  connections: ConnectionRecord[];
  verifiedRecipients: VerifiedRecipient[];
  allowedFolders: AllowedFolder[];
  providers: ProviderProfile[];
  globalLlmEnabled?: boolean;
}

function getRequiredConnectionKind(blockId: string): "email" | "telegram" | "folder" | null {
  if (blockId === "trigger.email" || blockId === "source.email" || blockId === "output.email") {
    return "email";
  }
  if (blockId === "source.telegram" || blockId === "output.telegram") {
    return "telegram";
  }
  if (
    blockId === "trigger.folder" ||
    blockId === "source.folder" ||
    blockId === "source.whatsapp_export" ||
    blockId === "output.file"
  ) {
    return "folder";
  }
  return null;
}

function usesLlmMode(params: Record<string, unknown>): string | null {
  const mode = params.mode;
  if (!mode || mode === "deterministic") return null;
  if (typeof mode === "object" && mode !== null && "kind" in mode) {
    const m = mode as { kind?: string; profileId?: string };
    return m.kind === "llm" ? (m.profileId ?? "") : null;
  }
  if (typeof mode === "string" && mode !== "deterministic") return mode;
  return null;
}

export function validateRoutinePlan(
  rawPlan: unknown,
  ctx: ValidationContext
): { valid: boolean; plan?: RoutinePlan; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = [];

  const parsed = RoutinePlanSchema.safeParse(rawPlan);
  if (!parsed.success) {
    for (const err of parsed.error.issues) {
      issues.push({
        path: err.path.join(".") || "plan",
        code: "invalid_schema",
        message: err.message
      });
    }
    return { valid: false, issues };
  }

  const plan = parsed.data;
  const connById = new Map(ctx.connections.map((c) => [c.id, c]));
  const providerById = new Map(ctx.providers.map((p) => [p.id, p]));
  const allowedFolderPaths = new Set(ctx.allowedFolders.map((f) => f.path.toLowerCase()));

  if (!isValidTimezone(plan.timezone)) {
    issues.push({
      path: "timezone",
      code: "invalid_timezone",
      message: `Zona waktu IANA tidak valid: ${plan.timezone}`
    });
  }

  const totalBlocks = 1 + plan.steps.length;
  if (totalBlocks > 20) {
    issues.push({
      path: "steps",
      code: "max_blocks_exceeded",
      message: `Maksimal 20 balok per routine (ditemukan ${totalBlocks}).`
    });
  }

  const triggerDef = getBlockDefinition(plan.trigger.block);
  if (!triggerDef) {
    issues.push({
      path: "trigger.block",
      code: "unknown_block",
      message: `Balok pemicu tidak dikenal: ${plan.trigger.block}`
    });
  } else if (triggerDef.kind !== "trigger") {
    issues.push({
      path: "trigger.block",
      code: "invalid_trigger_kind",
      message: `Balok ${plan.trigger.block} bukan pemicu.`
    });
  } else {
    const trigParams = triggerDef.params.safeParse(plan.trigger.params);
    if (!trigParams.success) {
      for (const e of trigParams.error.issues) {
        issues.push({
          path: `trigger.params.${e.path.join(".")}`,
          code: "invalid_params",
          message: e.message
        });
      }
    }
    if (plan.trigger.block === "trigger.schedule") {
      const tz = String(plan.trigger.params.timezone ?? plan.timezone);
      if (!isValidTimezone(tz)) {
        issues.push({
          path: "trigger.params.timezone",
          code: "invalid_timezone",
          message: `Zona waktu pemicu tidak valid: ${tz}`
        });
      }
      if (
        plan.trigger.params.frequency === "interval" &&
        Number(plan.trigger.params.intervalMinutes ?? 0) < 15
      ) {
        issues.push({
          path: "trigger.params.intervalMinutes",
          code: "interval_too_short",
          message: "Interval jadwal minimal 15 menit."
        });
      }
    }
    validateBlockContext(plan.trigger, "trigger", connById, ctx.verifiedRecipients, allowedFolderPaths, providerById, ctx.globalLlmEnabled ?? true, issues);
  }

  let sourceCount = 0;
  let hasOutputHistory = false;
  let currentPort: PortType | null = "none";

  const validateStep = (step: BlockInstance, pathPrefix: string, isBranchOutput = false): void => {
    const def = getBlockDefinition(step.block);
    if (!def) {
      issues.push({
        path: `${pathPrefix}.block`,
        code: "unknown_block",
        message: `Balok tidak dikenal: ${step.block}`
      });
      return;
    }

    if (def.kind === "trigger") {
      issues.push({
        path: `${pathPrefix}.block`,
        code: "duplicate_trigger",
        message: "Hanya boleh ada satu pemicu di posisi pertama."
      });
    }

    if (isBranchOutput && def.kind !== "output") {
      issues.push({
        path: `${pathPrefix}.block`,
        code: "branch_output_only",
        message: `Cabang logic.if hanya boleh berisi balok keluaran (ditemukan ${step.block}).`
      });
    }

    const pRes = def.params.safeParse(step.params);
    if (!pRes.success) {
      for (const e of pRes.error.issues) {
        issues.push({
          path: `${pathPrefix}.params.${e.path.join(".")}`,
          code: "invalid_params",
          message: e.message
        });
      }
    }

    if (!isBranchOutput) {
      if (def.kind === "source") {
        sourceCount += 1;
        currentPort = "items";
      } else {
        if (!isPortCompatible(currentPort, def.input)) {
          issues.push({
            path: pathPrefix,
            code: "port_mismatch",
            message: `Balok ${step.block} membutuhkan masukan '${def.input}', tetapi langkah sebelumnya menghasilkan '${currentPort}'.`
          });
        }
        if (def.output && def.output !== "none") {
          currentPort = def.output;
        }
      }
    }

    if (step.block === "output.history") {
      hasOutputHistory = true;
    }

    validateBlockContext(
      step,
      pathPrefix,
      connById,
      ctx.verifiedRecipients,
      allowedFolderPaths,
      providerById,
      ctx.globalLlmEnabled ?? true,
      issues
    );

    if (step.block === "logic.if") {
      const thenSteps = Array.isArray(step.params.then) ? (step.params.then as BlockInstance[]) : [];
      const elseSteps = Array.isArray(step.params.else) ? (step.params.else as BlockInstance[]) : [];
      thenSteps.forEach((b, i) => validateStep(b, `${pathPrefix}.params.then[${i}]`, true));
      elseSteps.forEach((b, i) => validateStep(b, `${pathPrefix}.params.else[${i}]`, true));
    }
  };

  plan.steps.forEach((step, idx) => validateStep(step, `steps[${idx}]`, false));

  if (sourceCount < 1) {
    issues.push({
      path: "steps",
      code: "missing_source",
      message: "Routine wajib memiliki minimal satu balok sumber."
    });
  }

  if (!hasOutputHistory) {
    issues.push({
      path: "steps",
      code: "missing_output_history",
      message: "Balok output.history wajib ada dan tidak bisa dihapus."
    });
  }

  return {
    valid: issues.length === 0,
    plan: issues.length === 0 ? plan : undefined,
    issues
  };
}

function validateBlockContext(
  step: BlockInstance,
  pathPrefix: string,
  connById: Map<string, ConnectionRecord>,
  verifiedRecipients: VerifiedRecipient[],
  allowedFolderPaths: Set<string>,
  providerById: Map<string, ProviderProfile>,
  globalLlmEnabled: boolean,
  issues: ValidationIssue[]
): void {
  const reqKind = getRequiredConnectionKind(step.block);
  if (reqKind) {
    const connId = typeof step.params.connectionId === "string" ? step.params.connectionId : "";
    const conn = connById.get(connId);
    if (!conn) {
      issues.push({
        path: `${pathPrefix}.params.connectionId`,
        code: "missing_connection",
        message: `Koneksi '${connId}' tidak ditemukan.`
      });
    } else {
      if (conn.kind !== reqKind) {
        issues.push({
          path: `${pathPrefix}.params.connectionId`,
          code: "connection_kind_mismatch",
          message: `Balok ${step.block} butuh koneksi jenis '${reqKind}', bukan '${conn.kind}'.`
        });
      }
      if (conn.status !== "ok") {
        issues.push({
          path: `${pathPrefix}.params.connectionId`,
          code: "connection_not_ok",
          message: `Koneksi '${conn.label}' belum berstatus aktif/teruji (status: ${conn.status}).`
        });
      }
      if (reqKind === "folder") {
        const folderPath = String(conn.config.path ?? "").toLowerCase();
        if (!folderPath || !allowedFolderPaths.has(folderPath)) {
          issues.push({
            path: `${pathPrefix}.params.connectionId`,
            code: "folder_not_allowed",
            message: `Folder untuk koneksi '${conn.label}' tidak ada di daftar folder yang diizinkan.`
          });
        }
      }
    }
  }

  if (step.block === "output.email") {
    const connId = String(step.params.connectionId ?? "");
    const toList = Array.isArray(step.params.to) ? (step.params.to as string[]) : [];
    for (const addr of toList) {
      const ok = verifiedRecipients.some(
        (r) =>
          r.connectionId === connId &&
          r.kind === "email" &&
          r.address.toLowerCase() === addr.toLowerCase()
      );
      if (!ok) {
        issues.push({
          path: `${pathPrefix}.params.to`,
          code: "unverified_recipient",
          message: `Alamat email tujuan '${addr}' belum diverifikasi.`
        });
      }
    }
  }

  if (step.block === "output.telegram") {
    const connId = String(step.params.connectionId ?? "");
    const chatId = String(step.params.chatId ?? "");
    const ok = verifiedRecipients.some(
      (r) => r.connectionId === connId && r.kind === "telegram_chat" && r.address === chatId
    );
    if (!ok) {
      issues.push({
        path: `${pathPrefix}.params.chatId`,
        code: "unverified_recipient",
        message: `Chat Telegram tujuan '${chatId}' belum diverifikasi.`
      });
    }
  }

  const def = getBlockDefinition(step.block);
  const profileId = usesLlmMode(step.params);
  if (def?.requiresLlm || profileId !== null) {
    if (!globalLlmEnabled) {
      issues.push({
        path: `${pathPrefix}.params.mode`,
        code: "llm_disabled",
        message: `Balok ${step.block} memerlukan LLM, tetapi mode global sedang Tanpa LLM.`
      });
    } else if (!profileId || !providerById.has(profileId)) {
      issues.push({
        path: `${pathPrefix}.params.mode`,
        code: "missing_llm_profile",
        message: `Profil LLM '${profileId ?? ""}' tidak ditemukan di Pengaturan.`
      });
    }
  }
}
