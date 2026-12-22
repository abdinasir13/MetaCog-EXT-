import { readFileSync } from "node:fs";

interface Problem {
  status: "CONFIRMED" | "POSSIBLE";
  location: string;
  problem: string;
  failure: string;
  evidence: string;
  rule: string;
}

interface Criterion {
  criterion: string;
  proven: boolean;
  evidence: string;
}

interface Review {
  commit: string;
  files_reviewed: string[];
  problems: Problem[];
  criteria: Criterion[];
  not_checked: string[];
}

function hasText(value: object, keys: string[]): boolean {
  return keys.every(
    (key) => typeof (value as Record<string, unknown>)[key] === "string",
  );
}

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}

function isProblem(value: unknown): value is Problem {
  return (
    isObject(value) &&
    "status" in value &&
    (value.status === "CONFIRMED" || value.status === "POSSIBLE") &&
    hasText(value, ["location", "problem", "failure", "evidence", "rule"])
  );
}

function isCriterion(value: unknown): value is Criterion {
  return (
    isObject(value) &&
    "proven" in value &&
    typeof value.proven === "boolean" &&
    hasText(value, ["criterion", "evidence"])
  );
}

function isText(value: unknown): value is string {
  return typeof value === "string";
}

function isListOf(value: unknown, isItem: (item: unknown) => boolean): boolean {
  return Array.isArray(value) && value.every(isItem);
}

function isReview(value: unknown): value is Review {
  return (
    isObject(value) &&
    hasText(value, ["commit"]) &&
    "files_reviewed" in value &&
    isListOf(value.files_reviewed, isText) &&
    "problems" in value &&
    isListOf(value.problems, isProblem) &&
    "criteria" in value &&
    isListOf(value.criteria, isCriterion) &&
    "not_checked" in value &&
    isListOf(value.not_checked, isText)
  );
}

function parseReview(output: string): Review | undefined {
  try {
    const value: unknown = JSON.parse(output);
    return isReview(value) ? value : undefined;
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}

function findGaps(
  review: Review,
  headCommit: string,
  changedFiles: string[],
): string[] {
  const gaps: string[] = [];
  if (review.commit !== headCommit) {
    gaps.push(
      `It reviewed commit ${review.commit}, but the latest is ${headCommit}.`,
    );
  }
  if (changedFiles.length === 0) {
    gaps.push("GitHub returned no changed files to compare with.");
  }
  const missed = changedFiles.filter(
    (file) => !review.files_reviewed.includes(file),
  );
  if (missed.length > 0) {
    gaps.push(`It left out these changed files: ${missed.join(", ")}.`);
  }
  return gaps;
}

function describeProblem(problem: Problem, index: number): string {
  const lines = [
    `**${String(index + 1)}. ${problem.status} \`${problem.location}\`: ${problem.problem}**`,
    `- How it fails: ${problem.failure}`,
    `- Evidence: ${problem.evidence}`,
  ];
  if (problem.rule) lines.push(`- Rule: ${problem.rule}`);
  return lines.join("\n");
}

function writeComment(review: Review, gaps: string[]): string {
  const sections = ["## Code review"];
  if (gaps.length > 0) {
    sections.push(
      ["**This review is incomplete.**", ...gaps.map((gap) => `- ${gap}`)].join(
        "\n",
      ),
    );
  }
  sections.push(
    ...(review.problems.length > 0
      ? review.problems.map(describeProblem)
      : ["No real problems found."]),
  );
  if (review.criteria.length > 0) {
    sections.push(
      [
        "### Criteria",
        ...review.criteria.map(
          ({ criterion, proven, evidence }) =>
            `- ${proven ? "Proven" : "Not proven"}: ${criterion} (${evidence})`,
        ),
      ].join("\n"),
    );
  }
  sections.push(
    [
      "### Reviewed",
      `- Commit: ${review.commit}`,
      `- Files: ${review.files_reviewed.join(", ")}`,
      ...review.not_checked.map((item) => `- Not checked: ${item}`),
    ].join("\n"),
  );
  return `${sections.join("\n\n")}\n`;
}

export function writeReport({
  output,
  headCommit,
  changedFiles,
}: {
  output: string;
  headCommit: string;
  changedFiles: string[];
}): { comment: string; gaps: string[]; problemCount: number } {
  const review = parseReview(output);
  if (!review) {
    return {
      comment: "",
      gaps: [
        "Claude returned no usable review. Read this run's log, then rerun the job.",
      ],
      problemCount: 0,
    };
  }
  const gaps = findGaps(review, headCommit, changedFiles);
  return {
    comment: writeComment(review, gaps),
    gaps,
    problemCount: review.problems.length,
  };
}

if (import.meta.main) {
  const { comment, gaps, problemCount } = writeReport({
    output: process.env.REVIEW_OUTPUT ?? "",
    headCommit: process.env.HEAD_COMMIT ?? "",
    changedFiles: readFileSync(0, "utf8").split("\n").filter(Boolean),
  });
  process.stdout.write(comment);
  for (const gap of gaps) console.error(gap);
  if (problemCount > 0) {
    console.error(
      `Problems reported: ${String(problemCount)}. Fix each one, or ask the owner about any that are wrong.`,
    );
  }
  process.exitCode = gaps.length > 0 || problemCount > 0 ? 1 : 0;
}
