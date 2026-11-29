import type { ReasoningEffort } from "./result.js";

const FULL: ReasoningEffort[] = ["low", "medium", "high", "xhigh", "max"];
const STANDARD: ReasoningEffort[] = ["low", "medium", "high"];

const EFFORT_RULES: Array<[RegExp, ReasoningEffort[]]> = [
  [/-(low|medium|high|xhigh)$/, []],
  [/claude-(instant|1|2)|claude-3-(haiku|sonnet|opus)|claude-3-5/, []],
  [/claude|haiku|sonnet|opus|fable/, FULL],
  [/deepseek-(chat|coder)|deepseek-v[23](?![.\d])/, []],
  [/deepseek/, ["low", "high", "max"]],
  [/gpt-oss/, STANDARD],
  [/^o[1-9](-|$)/, STANDARD],
  [/gpt-(3|4)|chatgpt-4/, []],
  [/gpt-([5-9]|\d{2})|codex|(^|[-_.])(terra|luna|sol|astra)([-_.:]|$)/, FULL],
  [/gemini-(1|2\.0)|gemma/, []],
  [/gemini/, STANDARD],
  [/grok-3-mini/, ["low", "high"]],
  [/grok/, []],
  [
    /(^|[-_.])(llama|mistral|mixtral|codestral|phi|qwen2|qwen-2|command|aya|granite|smollm|tinyllama|hermes|dolphin|whisper|embed)/,
    []
  ]
];

export function effortLevelsForModel(model: string): ReasoningEffort[] {
  const id = model.trim().toLowerCase().split("/").pop() ?? "";
  const rule = EFFORT_RULES.find(([pattern]) => pattern.test(id));
  return rule ? rule[1] : STANDARD;
}
