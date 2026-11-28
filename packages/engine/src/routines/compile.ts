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

function makeHttpStepNode(
  step: BlockInstance,
  routineId: string,
  index: number,
  x: number,
  y: number
): Record<string, unknown> {
  const def = getBlockDefinition(step.block);
  const label = def ? `${def.title} (${step.id})` : `${step.block} (${step.id})`;
  return {
    id: `step_${step.id}_${index}`,
    name: label,
    type: "n8n-nodes-base.httpRequest",
    typeVersion: 4.2,
    position: [x, y],
    parameters: {
      method: "POST",
      url: `={{ $env.NA_ENGINE_URL }}/routine-steps/${step.block}`,
      sendHeaders: true,
      headerParameters: {
        parameters: [
          { name: "x-na-token", value: "={{ $env.NA_SESSION_TOKEN }}" },
          { name: "content-type", value: "application/json" }
        ]
      },
      sendBody: true,
      specifyBody: "json",
      jsonBody: `={{ JSON.stringify({ routineId: ${JSON.stringify(routineId)}, runId: $json.runId || "", blockId: ${JSON.stringify(step.id)}, params: ${JSON.stringify(step.params)} }) }}`,
      options: {}
    }
  };
}

export function compileRoutinePlan(routineId: string, plan: RoutinePlan): CompiledN8nWorkflow {
  const workflowId = `na-routine-${routineId}`;
  const nodes: Array<Record<string, unknown>> = [];
  const connections: CompiledN8nWorkflow["connections"] = {};

  const connect = (fromName: string, toName: string, outputIndex = 0) => {
    if (!connections[fromName]) {
      connections[fromName] = { main: [] };
    }
    while (connections[fromName].main.length <= outputIndex) {
      connections[fromName].main.push([]);
    }
    connections[fromName].main[outputIndex]!.push({ node: toName, type: "main", index: 0 });
  };

  let x = 220;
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

  x += 260;
  const startRunNodeName = "Mulai Run";
  nodes.push({
    id: "step_start_run",
    name: startRunNodeName,
    type: "n8n-nodes-base.httpRequest",
    typeVersion: 4.2,
    position: [x, y],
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
      jsonBody: `={{ JSON.stringify({ routineId: ${JSON.stringify(routineId)}, triggerKind: "scheduled" }) }}`,
      options: {}
    }
  });
  connect(triggerNodeName, startRunNodeName, 0);

  let prevNodeName = startRunNodeName;

  if (plan.trigger.block === "trigger.folder" || plan.trigger.block === "trigger.email") {
    x += 260;
    const pollNode = makeHttpStepNode(
      { id: "poll", block: "poll", params: plan.trigger.params },
      routineId,
      0,
      x,
      y
    );
    nodes.push(pollNode);
    connect(prevNodeName, String(pollNode.name), 0);
    prevNodeName = String(pollNode.name);
  }

  plan.steps.forEach((step, idx) => {
    x += 260;
    if (step.block === "logic.if") {
      const ifName = `Kondisi (${step.id})`;
      const opMap: Record<string, string> = {
        ">": "gt",
        ">=": "gte",
        "<": "lt",
        "<=": "lte",
        "==": "equals",
        "!=": "notEquals"
      };
      const op = opMap[String(step.params.operator ?? ">")] ?? "gt";
      nodes.push({
        id: `if_${step.id}_${idx}`,
        name: ifName,
        type: "n8n-nodes-base.if",
        typeVersion: 2,
        position: [x, y],
        parameters: {
          conditions: {
            options: { caseSensitive: true, leftValue: "", typeValidation: "strict" },
            conditions: [
              {
                id: `cond_${step.id}`,
                leftValue: "={{ Number($json.value ?? 0) }}",
                rightValue: Number(step.params.threshold ?? 0),
                operator: { type: "number", operation: op }
              }
            ],
            combinator: "and"
          },
          options: {}
        }
      });
      connect(prevNodeName, ifName, 0);

      const thenSteps = Array.isArray(step.params.then) ? (step.params.then as BlockInstance[]) : [];
      const elseSteps = Array.isArray(step.params.else) ? (step.params.else as BlockInstance[]) : [];

      let thenPrev = ifName;
      thenSteps.forEach((b, bi) => {
        const node = makeHttpStepNode(b, routineId, bi, x + 260 * (bi + 1), y - 120);
        nodes.push(node);
        connect(thenPrev, String(node.name), bi === 0 ? 0 : 0);
        thenPrev = String(node.name);
      });

      let elsePrev = ifName;
      elseSteps.forEach((b, bi) => {
        const node = makeHttpStepNode(b, routineId, bi, x + 260 * (bi + 1), y + 120);
        nodes.push(node);
        connect(elsePrev, String(node.name), bi === 0 ? 1 : 0);
        elsePrev = String(node.name);
      });

      prevNodeName = ifName;
      return;
    }

    const node = makeHttpStepNode(step, routineId, idx + 1, x, y);
    nodes.push(node);
    connect(prevNodeName, String(node.name), 0);
    prevNodeName = String(node.name);
  });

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
