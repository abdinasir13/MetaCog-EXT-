import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test, vi } from "vitest";
import settings from "../../.claude/settings.json";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const hook = settings.hooks.SessionStart[0].hooks[0];

test("the stale rules hook stays quiet when CLAUDE.md matches origin/main", () => {
  const { checkout } = clonedRepository({ rules: "Old rule\n" });

  const output = execFileSync(hook.command, hook.args, {
    cwd: checkout,
    encoding: "utf8",
    input: JSON.stringify({ hook_event_name: "SessionStart" }),
  });

  expect(output).toBe("");
});

test("the stale rules hook warns when origin/main has newer rules that weren't fetched", () => {
  const { author, checkout } = clonedRepository({ rules: "Old rule\n" });
  publish(author, "CLAUDE.md", "New rule\n");

  const output = execFileSync(hook.command, hook.args, {
    cwd: checkout,
    encoding: "utf8",
    input: JSON.stringify({ hook_event_name: "SessionStart" }),
  });

  const warning =
    "CLAUDE.md differs from origin/main, so this session may be using out-of-date rules. To see how, run: git diff origin/main -- :/CLAUDE.md";
  expect(JSON.parse(output)).toEqual({
    systemMessage: warning,
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: warning,
    },
  });
});

test("the stale rules hook warns in a clone of a single other branch", () => {
  const { author, checkout } = clonedRepository({
    rules: "Old rule\n",
    onlyBranch: "topic",
  });
  publish(author, "CLAUDE.md", "New rule\n");

  const output = execFileSync(hook.command, hook.args, {
    cwd: checkout,
    encoding: "utf8",
    input: JSON.stringify({ hook_event_name: "SessionStart" }),
  });

  const warning =
    "CLAUDE.md differs from origin/main, so this session may be using out-of-date rules. To see how, run: git diff origin/main -- :/CLAUDE.md";
  expect(JSON.parse(output)).toEqual({
    systemMessage: warning,
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: warning,
    },
  });
});

test("the stale rules hook warns about an uncommitted change to CLAUDE.md", () => {
  const { checkout } = clonedRepository({ rules: "Old rule\n" });
  writeFileSync(join(checkout, "CLAUDE.md"), "Local rule\n");

  const output = execFileSync(hook.command, hook.args, {
    cwd: checkout,
    encoding: "utf8",
    input: JSON.stringify({ hook_event_name: "SessionStart" }),
  });

  const warning =
    "CLAUDE.md differs from origin/main, so this session may be using out-of-date rules. To see how, run: git diff origin/main -- :/CLAUDE.md";
  expect(JSON.parse(output)).toEqual({
    systemMessage: warning,
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: warning,
    },
  });
});

test("the stale rules hook warns when the session starts in a subfolder", () => {
  const { author, checkout } = clonedRepository({ rules: "Old rule\n" });
  publish(author, "CLAUDE.md", "New rule\n");
  const subfolder = join(checkout, "src");
  mkdirSync(subfolder);

  const output = execFileSync(hook.command, hook.args, {
    cwd: subfolder,
    encoding: "utf8",
    input: JSON.stringify({ hook_event_name: "SessionStart" }),
  });

  const warning =
    "CLAUDE.md differs from origin/main, so this session may be using out-of-date rules. To see how, run: git diff origin/main -- :/CLAUDE.md";
  expect(JSON.parse(output)).toEqual({
    systemMessage: warning,
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: warning,
    },
  });
});

test("the stale rules hook stays quiet when only another file changed on origin/main", () => {
  const { author, checkout } = clonedRepository({ rules: "Old rule\n" });
  publish(author, "README.md", "New text\n");

  const output = execFileSync(hook.command, hook.args, {
    cwd: checkout,
    encoding: "utf8",
    input: JSON.stringify({ hook_event_name: "SessionStart" }),
  });

  expect(output).toBe("");
});

test("the stale rules hook warns when the fetch fails, even if the last known rules match", () => {
  const { checkout } = clonedRepository({
    rules: "Old rule\n",
    origin: "unreachable",
  });

  const output = execFileSync(hook.command, hook.args, {
    cwd: checkout,
    encoding: "utf8",
    input: JSON.stringify({ hook_event_name: "SessionStart" }),
  });

  const warning =
    "Couldn't fetch origin/main, so this session may be using out-of-date rules. To see why, run: git fetch origin main";
  expect(JSON.parse(output)).toEqual({
    systemMessage: warning,
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: warning,
    },
  });
});

test("the stale rules hook also compares with the last known rules when the fetch fails", () => {
  const { checkout } = clonedRepository({
    rules: "Old rule\n",
    origin: "unreachable",
  });
  writeFileSync(join(checkout, "CLAUDE.md"), "Local rule\n");

  const output = execFileSync(hook.command, hook.args, {
    cwd: checkout,
    encoding: "utf8",
    input: JSON.stringify({ hook_event_name: "SessionStart" }),
  });

  const bothWarnings =
    "Couldn't fetch origin/main, so this session may be using out-of-date rules. To see why, run: git fetch origin main. " +
    "CLAUDE.md differs from origin/main, so this session may be using out-of-date rules. To see how, run: git diff origin/main -- :/CLAUDE.md";
  expect(JSON.parse(output)).toEqual({
    systemMessage: bothWarnings,
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: bothWarnings,
    },
  });
});

test("the stale rules hook warns when there is no origin/main to compare with", () => {
  const { checkout } = clonedRepository({
    rules: "Old rule\n",
    origin: "removed",
  });

  const output = execFileSync(hook.command, hook.args, {
    cwd: checkout,
    encoding: "utf8",
    input: JSON.stringify({ hook_event_name: "SessionStart" }),
  });

  const warning =
    "Couldn't fetch origin/main, so this session may be using out-of-date rules. To see why, run: git fetch origin main";
  expect(JSON.parse(output)).toEqual({
    systemMessage: warning,
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: warning,
    },
  });
});

function clonedRepository({
  rules,
  onlyBranch,
  origin = "reachable",
}: {
  rules: string;
  onlyBranch?: string;
  origin?: "reachable" | "unreachable" | "removed";
}) {
  const root = mkdtempSync(join(tmpdir(), "stale-rules-"));
  onTestFinished(() => {
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  });
  const author = join(root, "author");
  const checkout = join(root, "checkout");
  git(root, "init", "--quiet", "--bare", "--initial-branch=main", "origin");
  git(root, "clone", "--quiet", "origin", "author");
  publish(author, "CLAUDE.md", rules);
  if (onlyBranch === undefined) {
    git(root, "clone", "--quiet", "origin", "checkout");
  } else {
    git(author, "push", "--quiet", "origin", `HEAD:${onlyBranch}`);
    const single = ["--single-branch", "--branch", onlyBranch];
    git(root, "clone", "--quiet", ...single, "origin", "checkout");
  }
  if (origin === "unreachable") {
    git(checkout, "remote", "set-url", "origin", join(root, "missing"));
  }
  if (origin === "removed") git(checkout, "remote", "remove", "origin");
  return { author, checkout };
}

function publish(author: string, file: string, text: string): void {
  writeFileSync(join(author, file), text);
  git(author, "add", file);
  git(author, "commit", "--quiet", "--message", `Write ${file}`);
  git(author, "push", "--quiet", "origin", "HEAD:main");
}

function git(cwd: string, ...args: string[]): void {
  const identity = ["-c", "user.name=Test", "-c", "user.email=test@invalid"];
  execFileSync("git", [...identity, ...args], { cwd, stdio: "pipe" });
}
