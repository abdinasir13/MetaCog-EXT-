import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";
import settings from "../../.claude/settings.json";

const hook = settings.hooks.PostToolUse[0].hooks[0];

function runHook(command: string, stdout = ""): string {
  return execFileSync(hook.command, hook.args, {
    encoding: "utf8",
    input: JSON.stringify({
      tool_name: "Bash",
      tool_input: { command },
      tool_response: { stdout },
    }),
  });
}

test.each([
  "git merge",
  "git merge main",
  "cd repo && git merge --no-ff topic",
  "gh pr merge 12 --merge",
  "git merge topic; echo ${PIPESTATUS[0]}",
])("the retro hook asks for a retro after: %s", (command) => {
  const output: unknown = JSON.parse(runHook(command));
  expect(output).toHaveProperty(
    "hookSpecificOutput.hookEventName",
    "PostToolUse",
  );
  expect(output).toHaveProperty(
    "hookSpecificOutput.additionalContext",
    expect.stringContaining(".agents/skills/retro/SKILL.md"),
  );
});

test.each([
  "git merge-base HEAD main",
  "git mergetool",
  "git log --merges",
  "gh pr view 12",
  "ls; echo ${PIPESTATUS[0]}",
])("the retro hook stays quiet after: %s", (command) => {
  expect(runHook(command)).toBe("");
});

test("the retro hook ignores a merge mentioned only in a command's output", () => {
  expect(runHook("git status", "use git merge --abort")).toBe("");
});

test("the retro hook has no if filter, which would run it on commands Claude Code can't parse", () => {
  expect(hook).not.toHaveProperty("if");
});
