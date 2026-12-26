import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

// The commit rules in CLAUDE.md that a script can check. CI runs this on every
// PR; `npm run check:commits` runs it on the current branch.

export type Commit = { sha: string; subject: string; body: string; files: string[] };

const CONVENTIONAL =
  /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^()]+\))?!?: \S/;
// What `git revert` writes, which the rollback runbook uses.
const GIT_REVERT = /^(Revert|Reapply) "/;
const NEEDS_TEST = /^(feat|fix)\b/;
const TEST = /\.(test|spec)\.tsx?$/;
const CODE = /\.(tsx?|[cm]?js|sh|py)$/;
const NOT_LOGIC = /(\.config\.ts|\.d\.ts)$/;
const REASON = /^\[(user|auto)\] no test over .+ because .+/m;

export const commitProblems = (commits: readonly Commit[]): string[] => {
  const problems: string[] = [];
  let tested = false;
  for (const { sha, subject, body, files } of commits) {
    const label = `${sha.slice(0, 7)} ${subject}`;
    tested ||= files.some((file) => TEST.test(file));
    if (!CONVENTIONAL.test(subject) && !GIT_REVERT.test(subject)) {
      problems.push(`${label}: the subject is not a Conventional Commit, "<type>[(scope)]: <subject>"`);
      continue;
    }
    const logic = files.some((file) => CODE.test(file) && !TEST.test(file) && !NOT_LOGIC.test(file));
    if (NEEDS_TEST.test(subject) && logic && !tested && !REASON.test(body)) {
      problems.push(
        `${label}: changes code with no test here or earlier on the branch. ` +
          "Add one, or a line in the body: [auto] no test over <test> because <reason>",
      );
    }
  }
  return problems;
};

const git = (...args: string[]): string =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

const lines = (text: string): string[] => text.split("\n").filter((line) => line !== "");

const readCommits = (range: string): Commit[] =>
  lines(git("rev-list", "--reverse", "--no-merges", range, "--")).map((sha) => ({
    sha,
    subject: git("show", "-s", "--format=%s", sha).trim(),
    body: git("show", "-s", "--format=%b", sha),
    files: lines(git("show", "--format=", "--name-only", sha)),
  }));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const range = process.argv[2] ?? "origin/development..HEAD";
  const commits = readCommits(range);
  const problems = commitProblems(commits);
  for (const problem of problems) console.error(problem);
  console.log(`${commits.length} commits checked in ${range}, ${problems.length} problems`);
  process.exitCode = problems.length === 0 ? 0 : 1;
}
