import { createHash } from "node:crypto";
import { getBlockDefinition, type BlockInstance, type RoutinePlan } from "@notulagentic/shared";
import { triggerToCronExpression } from "./timeRange.js";

export interface CompiledN8nWorkflow {
  id: string;
  name: string;
  active: boolean;
  nodes: Array<Record<string, unknown>>;
  connections: Record<string, { main: Array<Array<{ node: string; type: "main"; index: number }>> }>;
  settings: {
    timezone: string;
    errorWorkflow: string;
  };
  tags: Array<{ name: string }>;
  hash: string;
}

export function compileRoutinePlan(routineId: string, plan: RoutinePlan): CompiledN8nWorkflow {
  const workflowId = `na-routine-${routineId}`;
  const nodes: Array<Record<string, unknown>> = [];

  const x = 220;
  const y = 300;
  let triggerNodeName = "Pemicu Manual";

  if (plan.trigger.block === "trigger.schedule") {
    const cronExpr = triggerToCronExpression(plan.trigger) ?? "0 8 * * *";
    triggerNodeName = "Jadwal Routine";
    nodes.push({
      id: "trigger_schedule",
      name: triggerNodeName,
      type: "n8n-nodes-base.scheduleTrigger",
      typeVersion: 1.2,
      position: [x, y],
      parameters: {
        rule: {
          interval: [{ field: "cronExpression", expression: cronExpr }]
        }
      }
    });
  } else if (plan.trigger.block === "trigger.folder" || plan.trigger.block === "trigger.email") {
    const pollMinutes = Math.max(5, Number(plan.trigger.params.pollMinutes ?? 15));
    triggerNodeName = "Jadwal Polling";
    nodes.push({
      id: "trigger_poll_schedule",
      name: triggerNodeName,
      type: "n8n-nodes-base.scheduleTrigger",
      typeVersion: 1.2,
      position: [x, y],
      parameters: {
        rule: {
          interval: [{ field: "minutes", minutesInterval: pollMinutes }]
        }
      }
    });
  } else {
    triggerNodeName = "Pemicu Webhook Manual";
    nodes.push({
      id: "trigger_manual_webhook",
      name: triggerNodeName,
      type: "n8n-nodes-base.webhook",
      typeVersion: 2,
      position: [x, y],
      webhookId: `na-routine-manual-${routineId}`,
      parameters: {
        httpMethod: "POST",
        path: `na/routine/${routineId}`,
        responseMode: "lastNode",
        options: {}
      }
    });
  }

  const runNodeName = "Jalankan routine";
  nodes.push({
    id: "run_routine",
    name: runNodeName,
    type: "n8n-nodes-base.httpRequest",
    typeVersion: 4.2,
    position: [x + 260, y],
    notes: describeSteps(plan.steps).join("\n"),
    notesInFlow: true,
    parameters: {
      method: "POST",
      url: "={{ $env.NA_ENGINE_URL }}/routine-steps/start",
      sendHeaders: true,
      headerParameters: {
        parameters: [
          { name: "x-na-token", value: "={{ $env.NA_SESSION_TOKEN }}" },
          { name: "content-type", value: "application/json" }
        ]
      },
      sendBody: true,
      specifyBody: "json",
      jsonBody: `={{ JSON.stringify({ routineId: ${JSON.stringify(routineId)} }) }}`,
      options: {}
    }
  });
  const connections: CompiledN8nWorkflow["connections"] = {
    [triggerNodeName]: { main: [[{ node: runNodeName, type: "main", index: 0 }]] }
  };

  const payloadWithoutHash = {
    id: workflowId,
    name: `NotulAgentic: ${plan.name}`,
    active: false,
    nodes,
    connections,
    settings: {
      timezone: plan.timezone,
      errorWorkflow: "na-error-v1"
    },
    tags: [{ name: "notulagentic-routine" }]
  };

  const hash = createHash("sha256")
    .update(JSON.stringify(payloadWithoutHash))
    .digest("hex");

  return { ...payloadWithoutHash, hash };
}

function describeSteps(steps: BlockInstance[], indent = ""): string[] {
  return steps.flatMap((step, index) => {
    const title = getBlockDefinition(step.block)?.title ?? step.block;
    const line = `${indent}${index + 1}. ${title}`;
    if (step.block !== "logic.if") return [line];
    const thenSteps = (step.params.then as BlockInstance[] | undefined) ?? [];
    const elseSteps = (step.params.else as BlockInstance[] | undefined) ?? [];
    return [
      line,
      `${indent}   Jika ya:`,
      ...describeSteps(thenSteps, `${indent}      `),
      `${indent}   Jika tidak:`,
      ...describeSteps(elseSteps, `${indent}      `)
    ];
  });
}
