import { describe, expect, it } from "vitest";
import { findFreePort } from "./ports.js";

describe("findFreePort", () => {
  it("allocates a valid ephemeral port on 127.0.0.1", async () => {
    const port = await findFreePort("127.0.0.1");
    expect(port).toBeGreaterThan(0);
    expect(port).toBeLessThan(65536);
  });
});
