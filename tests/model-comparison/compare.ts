import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { candidates } from "./candidates.ts";

const measure = join(import.meta.dirname, "measure.ts");

for (const { name } of candidates) {
  const result: unknown = JSON.parse(
    execFileSync(process.execPath, ["--expose-gc", measure, name], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    }),
  );
  console.log(result);
}
