import { afterEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { createEngineServer } from "../server.js";

const servers: FastifyInstance[] = [];
const headers = { "x-na-token": "t" };

afterEach(async () => {
  while (servers.length > 0) await servers.pop()?.close();
});

async function setup() {
  const requests: Array<Record<string, unknown>> = [];
  const mock = Fastify();
  servers.push(mock);
  mock.get("/v1/models", async () => ({
    data: [{ id: "small-model", context_length: 2000 }, { id: "big-model" }]
  }));
  mock.post("/v1/chat/completions", async (req, reply) => {
    const body = req.body as Record<string, unknown>;
    requests.push(body);
    const messages = body.messages as Array<{ role: string; content: string }>;
    const isCompact = messages[0]?.content.startsWith("Summarize the conversation");
    const payload = {
      choices: [
        {
          message: {
            content: isCompact ? "- user asked about invoices" : `reply ${requests.length}`
          }
        }
      ],
      usage: { prompt_tokens: 10, completion_tokens: 3 }
    };
    return reply.type("application/json").send(`${JSON.stringify(payload)}\n\ndata: [DONE]\n\n`);
  });
  const baseUrl = `${await mock.listen({ host: "127.0.0.1", port: 0 })}/v1`;

  const app = createEngineServer({ sessionToken: "t" });
  servers.push(app);
  await app.inject({
    method: "POST",
    url: "/providers",
    headers,
    payload: { id: "prov-1", preset: "custom", label: "Mock", baseUrl, defaultModel: "big-model" }
  });
  return { app, requests };
}

describe("chat sessions", () => {
  it("sends model and effort, keeps history, and compacts it", async () => {
    const { app, requests } = await setup();

    const models = await app.inject({
      method: "POST",
      url: "/llm/models",
      headers,
      payload: { profileId: "prov-1" }
    });
    expect(models.json().models).toEqual([
      { id: "big-model" },
      { id: "small-model", contextWindow: 2000 }
    ]);

    const skills = (await app.inject({ method: "GET", url: "/skills", headers })).json().skills;
    const created = await app.inject({
      method: "POST",
      url: "/chat/sessions",
      headers,
      payload: {
        profileId: "prov-1",
        model: "small-model",
        effort: "high",
        skillIds: [skills[0].id]
      }
    });
    const sessionId = created.json().session.id as string;
    expect(created.json().context.contextWindow).toBe(2000);

    const first = await app.inject({
      method: "POST",
      url: `/chat/sessions/${sessionId}/messages`,
      headers,
      payload: { content: "What is in the invoice?" }
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().session.title).toBe("What is in the invoice?");
    expect(requests[0]).toMatchObject({ model: "small-model", reasoning_effort: "high" });
    expect(requests[0]).not.toHaveProperty("temperature");
    expect((requests[0]!.messages as Array<{ content: string }>)[0]!.content).toContain(
      skills[0].instructions
    );

    await app.inject({
      method: "POST",
      url: `/chat/sessions/${sessionId}/messages`,
      headers,
      payload: { content: "And the total?" }
    });
    expect((requests[1]!.messages as unknown[]).length).toBe(4);

    const compacted = await app.inject({
      method: "POST",
      url: `/chat/sessions/${sessionId}/compact`,
      headers
    });
    const detail = compacted.json();
    expect(detail.messages.at(-1)).toMatchObject({
      kind: "compact",
      content: "- user asked about invoices"
    });
    expect(detail.context.breakdown.history).toBeLessThan(20);

    await app.inject({
      method: "POST",
      url: `/chat/sessions/${sessionId}/messages`,
      headers,
      payload: { content: "Thanks" }
    });
    const afterCompact = requests.at(-1)!.messages as Array<{ role: string; content: string }>;
    expect(afterCompact.map((m) => m.role)).toEqual(["system", "system", "user"]);
    expect(afterCompact[1]!.content).toContain("user asked about invoices");
  });

  it("drops the user message when the provider fails", async () => {
    const { app } = await setup();
    await app.inject({
      method: "POST",
      url: "/providers",
      headers,
      payload: {
        id: "prov-dead",
        preset: "custom",
        label: "Dead",
        baseUrl: "http://127.0.0.1:9/v1",
        defaultModel: "x"
      }
    });
    const created = await app.inject({
      method: "POST",
      url: "/chat/sessions",
      headers,
      payload: { profileId: "prov-dead", model: "x" }
    });
    const sessionId = created.json().session.id as string;
    const res = await app.inject({
      method: "POST",
      url: `/chat/sessions/${sessionId}/messages`,
      headers,
      payload: { content: "hello" }
    });
    expect(res.statusCode).toBe(502);
    const detail = await app.inject({ method: "GET", url: `/chat/sessions/${sessionId}`, headers });
    expect(detail.json().messages).toEqual([]);
  });
});
