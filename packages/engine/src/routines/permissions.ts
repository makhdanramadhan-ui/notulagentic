import {
  getBlockDefinition,
  type BlockInstance,
  type ConnectionRecord,
  type PermissionEntry,
  type ProviderProfile,
  type RoutinePlan
} from "@notulagentic/shared";

export interface PermissionContext {
  connections: ConnectionRecord[];
  providers: ProviderProfile[];
  previousPlan?: RoutinePlan | null;
}

function collectPermissions(
  plan: RoutinePlan,
  connections: Map<string, ConnectionRecord>,
  providers: Map<string, ProviderProfile>
): PermissionEntry[] {
  const entries = new Map<string, PermissionEntry>();

  const inspect = (step: BlockInstance): void => {
    const def = getBlockDefinition(step.block);
    if (def) {
      for (const perm of def.permissions(step.params)) {
        let label = perm.label;
        const connId = typeof step.params.connectionId === "string" ? step.params.connectionId : "";
        const conn = connections.get(connId);
        if (conn) {
          label = label.replace(`(${connId})`, `(${conn.label})`);
        }
        entries.set(perm.key, { ...perm, label });
      }
    }

    const mode = step.params.mode;
    let profileId: string | null = null;
    if (typeof mode === "object" && mode !== null && "kind" in mode) {
      const m = mode as { kind?: string; profileId?: string };
      if (m.kind === "llm" && m.profileId) profileId = m.profileId;
    } else if (typeof mode === "string" && mode !== "deterministic") {
      profileId = mode;
    }

    if (profileId) {
      const prov = providers.get(profileId);
      const isLocal =
        prov?.preset === "ollama" ||
        prov?.preset === "lmstudio" ||
        (prov?.baseUrl ?? "").includes("127.0.0.1") ||
        (prov?.baseUrl ?? "").includes("localhost");
      if (prov && !isLocal) {
        const key = `llm:${prov.id}`;
        entries.set(key, {
          key,
          category: "llm",
          label: `Isi data terproses dikirim ke ${prov.label} (${prov.defaultModel})`
        });
      }
    }

    if (step.block === "logic.if") {
      const thenSteps = Array.isArray(step.params.then) ? (step.params.then as BlockInstance[]) : [];
      const elseSteps = Array.isArray(step.params.else) ? (step.params.else as BlockInstance[]) : [];
      thenSteps.forEach(inspect);
      elseSteps.forEach(inspect);
    }
  };

  inspect(plan.trigger);
  plan.steps.forEach(inspect);

  entries.set("never:destructive", {
    key: "never:destructive",
    category: "never",
    label: "Tidak akan menghapus, memindahkan, atau mengubah email maupun file apa pun"
  });

  return [...entries.values()];
}

export function buildPermissionCard(plan: RoutinePlan, ctx: PermissionContext): PermissionEntry[] {
  const connMap = new Map(ctx.connections.map((c) => [c.id, c]));
  const provMap = new Map(ctx.providers.map((p) => [p.id, p]));
  const current = collectPermissions(plan, connMap, provMap);
  if (!ctx.previousPlan) return current;

  const prevKeys = new Set(
    collectPermissions(ctx.previousPlan, connMap, provMap).map((p) => p.key)
  );
  return current.map((entry) => ({
    ...entry,
    isNew: entry.category !== "never" && !prevKeys.has(entry.key)
  }));
}
