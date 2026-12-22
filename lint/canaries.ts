import { ESLint } from "eslint";

const canaries = [
  { file: "lint/canary/comment.ts", rule: "metacog/no-comments" },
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
