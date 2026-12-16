import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import settings from "../../.claude/settings.json";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const hook = settings.hooks.SessionStart[0].hooks[0];

let root: string;
let author: string;
let checkout: string;

function git(cwd: string, ...args: string[]): void {
  const identity = ["-c", "user.name=Test", "-c", "user.email=test@invalid"];
  execFileSync("git", [...identity, ...args], { cwd, stdio: "pipe" });
}

function publish(file: string, text: string): void {
  writeFileSync(join(author, file), text);
  git(author, "add", file);
  git(author, "commit", "--quiet", "--message", `Write ${file}`);
  git(author, "push", "--quiet", "origin", "HEAD:main");
}

function runHook(cwd = checkout): string {
  return execFileSync(hook.command, hook.args, {
    cwd,
    encoding: "utf8",
    input: JSON.stringify({ hook_event_name: "SessionStart" }),
  });
}

function expectWarning(stdout: string): void {
  const output: unknown = JSON.parse(stdout);
  const warning: unknown = expect.stringContaining(
    "CLAUDE.md differs from origin/main",
  );
  expect(output).toHaveProperty("systemMessage", warning);
  expect(output).toHaveProperty(
    "hookSpecificOutput.hookEventName",
    "SessionStart",
  );
  expect(output).toHaveProperty(
    "hookSpecificOutput.additionalContext",
    warning,
  );
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "stale-rules-"));
  author = join(root, "author");
  checkout = join(root, "checkout");
  git(root, "init", "--quiet", "--bare", "--initial-branch=main", "origin");
  git(root, "clone", "--quiet", "origin", "author");
  publish("CLAUDE.md", "Old rule\n");
  git(root, "clone", "--quiet", "origin", "checkout");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

test("the stale rules hook stays quiet when CLAUDE.md matches origin/main", () => {
  expect(runHook()).toBe("");
});

test("the stale rules hook warns when origin/main has newer rules that weren't fetched", () => {
  publish("CLAUDE.md", "New rule\n");
  expectWarning(runHook());
});

test("the stale rules hook warns about an uncommitted change to CLAUDE.md", () => {
  writeFileSync(join(checkout, "CLAUDE.md"), "Local rule\n");
  expectWarning(runHook());
});

test("the stale rules hook warns when the session starts in a subfolder", () => {
  publish("CLAUDE.md", "New rule\n");
  const subfolder = join(checkout, "src");
  mkdirSync(subfolder);
  expectWarning(runHook(subfolder));
});

test("the stale rules hook stays quiet when only another file changed on origin/main", () => {
  publish("README.md", "New text\n");
  expect(runHook()).toBe("");
});

test("the stale rules hook stays quiet when the fetch fails and the last known rules match", () => {
  git(checkout, "remote", "set-url", "origin", join(root, "missing"));
  expect(runHook()).toBe("");
});

test("the stale rules hook compares with the last known rules when the fetch fails", () => {
  git(checkout, "remote", "set-url", "origin", join(root, "missing"));
  writeFileSync(join(checkout, "CLAUDE.md"), "Local rule\n");
  expectWarning(runHook());
});

test("the stale rules hook stays quiet when there is no origin/main to compare with", () => {
  git(checkout, "remote", "remove", "origin");
  expect(runHook()).toBe("");
});
