import { describe, expect, it } from "vitest";
import { effortLevelsForModel } from "./effort.js";

describe("effortLevelsForModel", () => {
  it.each([
    ["claude-opus-4.5", ["low", "medium", "high", "xhigh", "max"]],
    ["anthropic/claude-haiku-4.5", ["low", "medium", "high", "xhigh", "max"]],
    ["gpt-6-luna", ["low", "medium", "high", "xhigh", "max"]],
    ["oc/deepseek-v4.1-flash-free", ["low", "high", "max"]],
    ["deepseek-chat", []],
    ["o4-mini", ["low", "medium", "high"]],
    ["grok-3-mini", ["low", "high"]],
    ["qwen2.5:7b", []],
    ["llama3.1:8b", []],
    ["claude-3-5-sonnet-latest", []],
    ["FREEGACOR", ["low", "medium", "high"]],
    ["gemini-4-neon-high", []]
  ])("%s", (model, levels) => {
    expect(effortLevelsForModel(model)).toEqual(levels);
  });
});
