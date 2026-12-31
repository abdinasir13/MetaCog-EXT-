import { ESLint } from "eslint";

const canaries = [
  { file: "lint/canary/comment.ts", rule: "metacog/no-comments" },
  { file: "lint/canary/outside-domain.ts", rule: "no-undef" },
  { file: "lint/canary/outside-domain.ts", rule: "no-restricted-globals" },
  { file: "lint/canary/outside-domain.ts", rule: "no-restricted-properties" },
  { file: "lint/canary/outside-domain.ts", rule: "no-restricted-imports" },
  { file: "lint/canary/outside-domain.ts", rule: "no-restricted-syntax" },
];

const eslint = new ESLint({ ignore: false });

for (const { file, rule } of canaries) {
  const results = await eslint.lintFiles(file);
  const caught = results.some(({ messages }) =>
    messages.some(({ ruleId }) => ruleId === rule),
  );
  console.log(`${caught ? "caught" : "MISSED"} ${rule} in ${file}`);
  if (!caught) process.exitCode = 1;
}
