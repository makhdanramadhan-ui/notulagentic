import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cases = JSON.parse(
  readFileSync(path.join(rootDir, "eval", "sets", "routines-30.json"), "utf8")
);

const byType = cases.reduce((acc, c) => {
  acc[c.expectedType] = (acc[c.expectedType] ?? 0) + 1;
  return acc;
}, {});

console.log(
  JSON.stringify(
    {
      total: cases.length,
      breakdown: byType,
      languages: {
        id: cases.filter((c) => c.lang === "id").length,
        en: cases.filter((c) => c.lang === "en").length
      }
    },
    null,
    2
  )
);
