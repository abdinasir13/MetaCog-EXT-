import { spawnSync } from "node:child_process";
import { expect, test } from "vitest";
import { writeReport } from "../../.github/scripts/review-result.ts";

const review = {
  commit: "abc123",
  files_reviewed: ["src/graph.ts", "src/title.ts"],
  problems: [
    {
      status: "POSSIBLE",
      location: "src/graph.ts:42",
      problem: "A missing title draws an empty node.",
      failure: "A tab without a title shows nothing to select.",
      evidence: "The title is used without a fallback.",
      rule: "E6",
    },
  ],
  criteria: [
    { criterion: "E6", proven: false, evidence: "No test covers it." },
  ],
  not_checked: ["The browser tests were not run."],
};

function report(
  changes: object = {},
  changedFiles = ["src/graph.ts", "src/title.ts"],
) {
  return writeReport({
    output: JSON.stringify({ ...review, ...changes }),
    headCommit: "abc123",
    changedFiles,
  });
}

test("a review of every changed file on the latest commit has no gaps", () => {
  expect(report().gaps).toEqual([]);
});

test("the comment shows each problem, criterion, and unchecked item", () => {
  const { comment } = report();
  expect(comment).toContain("POSSIBLE `src/graph.ts:42`");
  expect(comment).toContain("A tab without a title shows nothing to select.");
  expect(comment).toContain("Not proven: E6");
  expect(comment).toContain("The browser tests were not run.");
  expect(comment).toContain("abc123");
});

test("the comment says so when no problems were found", () => {
  expect(report({ problems: [] }).comment).toContain("No real problems found.");
});

test("a review of another commit is a gap", () => {
  const { comment, gaps } = report({ commit: "def456" });
  expect(gaps).toEqual([expect.stringContaining("def456")]);
  expect(comment).toContain("This review is incomplete.");
});

test("a changed file the review left out is a gap", () => {
  const { gaps } = report({ files_reviewed: ["src/graph.ts"] });
  expect(gaps).toEqual([expect.stringContaining("src/title.ts")]);
});

test("an empty list of changed files is a gap", () => {
  expect(report({}, []).gaps).toHaveLength(1);
});

test.each([
  ["nothing", ""],
  ["text that is not JSON", "No issues found."],
  ["null", "null"],
  ["an empty object", "{}"],
  [
    "a problem without a location",
    JSON.stringify({ ...review, problems: [{}] }),
  ],
  [
    "files that are not a list",
    JSON.stringify({ ...review, files_reviewed: "all" }),
  ],
])("a result of %s is a gap with no comment", (_name, output) => {
  const { comment, gaps } = writeReport({
    output,
    headCommit: "abc123",
    changedFiles: ["src/graph.ts"],
  });
  expect(comment).toBe("");
  expect(gaps).toEqual([expect.stringContaining("no usable review")]);
});

function runScript(output: string) {
  return spawnSync("node", [".github/scripts/review-result.ts"], {
    encoding: "utf8",
    input: "src/graph.ts\nsrc/title.ts\n",
    env: { ...process.env, REVIEW_OUTPUT: output, HEAD_COMMIT: "abc123" },
  });
}

test("the script prints the comment and passes for a complete review with no problems", () => {
  const { status, stdout } = runScript(
    JSON.stringify({ ...review, problems: [] }),
  );
  expect(status).toBe(0);
  expect(stdout).toContain("No real problems found.");
});

test.each(["CONFIRMED", "POSSIBLE"])(
  "the script prints the comment and fails for a complete review with a %s problem",
  (problemStatus) => {
    const problems = review.problems.map((problem) => ({
      ...problem,
      status: problemStatus,
    }));
    const { status, stdout, stderr } = runScript(
      JSON.stringify({ ...review, problems }),
    );
    expect(status).toBe(1);
    expect(stdout).toContain(`${problemStatus} \`src/graph.ts:42\``);
    expect(stdout).not.toContain("This review is incomplete.");
    expect(stderr).toContain("Problems reported: 1.");
  },
);

test("the script fails and prints no comment when there was no review", () => {
  const { status, stdout, stderr } = runScript("");
  expect(status).toBe(1);
  expect(stdout).toBe("");
  expect(stderr).toContain("no usable review");
});
