import { createEngineServer } from "./server.js";

const port = Number(process.env.NA_ENGINE_PORT ?? "0");
const sessionToken = process.env.NA_SESSION_TOKEN;
const n8nUrl = process.env.NA_N8N_URL;
const webhookSecret = process.env.NA_WEBHOOK_SECRET;

if (!sessionToken) {
  console.error("NA_SESSION_TOKEN is required");
  process.exit(1);
}

const server = createEngineServer({
  sessionToken,
  n8nUrl,
  webhookSecret
});

async function shutdown(signal: string): Promise<void> {
  try {
    await server.close();
  } finally {
    console.log(`Engine stopped (${signal})`);
    process.exit(0);
  }
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

const address = await server.listen({ host: "127.0.0.1", port });
console.log(JSON.stringify({ event: "engine_ready", url: address, pid: process.pid }));
