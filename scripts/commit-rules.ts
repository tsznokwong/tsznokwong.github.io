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
const TEST = /\.(test|spec)\.[cm]?[jt]sx?$/;
const CODE = /\.([cm]?[jt]sx?|sh|py)$/;
const NOT_LOGIC = /(\.config\.[cm]?[jt]s|\.d\.[cm]?ts)$/;
const REASON = /^\[(user|auto)\] no test over (?!<test>).+ because .+/m;

export const commitProblems = (commits: readonly Commit[]): string[] => {
  const problems: string[] = [];
  let tested = false;
  for (const { sha, subject, body, files } of commits) {
    const label = `${sha.slice(0, 7)} ${subject}`;
    tested ||= files.some((file) => TEST.test(file));
    if (!CONVENTIONAL.test(subject) && !GIT_REVERT.test(subject)) {
      problems.push(`${label}: the subject is not a Conventional Commit, "<type>[(scope)]: <subject>". Reword the commit: a new one won't fix it`);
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

const git = (cwd: string, ...args: string[]): string =>
  execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

const split = (text: string, by: string): string[] => text.split(by).filter((part) => part !== "");

export const readCommits = (range: string, cwd = "."): Commit[] =>
  split(git(cwd, "rev-list", "--reverse", "--no-merges", range, "--"), "\n").map((sha) => ({
    sha,
    subject: git(cwd, "show", "-s", "--format=%s", sha).trim(),
    body: git(cwd, "show", "-s", "--format=%b", sha),
    // -z keeps git from quoting names; the filter leaves out deleted
    // files, so a commit that only deletes code needs no test.
    files: split(git(cwd, "show", "--format=", "--name-only", "--diff-filter=d", "-z", sha), "\0"),
  }));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const range = process.argv[2] ?? "origin/development..HEAD";
  const commits = readCommits(range);
  const problems = commitProblems(commits);
  for (const problem of problems) console.error(problem);
  console.log(`${commits.length} commits checked in ${range}, ${problems.length} problems`);
  process.exitCode = problems.length === 0 ? 0 : 1;
}
