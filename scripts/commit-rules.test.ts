// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { commitProblems, readCommits, type Commit } from "./commit-rules";

const commit = (subject: string, files: string[] = [], body = ""): Commit => ({ sha: "abc1234", subject, body, files });
const check = (...commits: Commit[]) => commitProblems(commits);

describe("commit subjects", () => {
  it.each([
    "feat(travel): add Lisbon",
    "fix: correct a date",
    "ci!: drop a workflow",
    "revert: feat(travel): add Lisbon",
    "chore(deps-dev): bump vite from 8.4.2 to 8.4.4",
    'Revert "feat(travel): add Lisbon"',
    'Reapply "feat(travel): add Lisbon"',
  ])("accepts %s", (subject) => {
    expect(check(commit(subject))).toEqual([]);
  });

  it.each(["Add Lisbon", "feature: add Lisbon", "feat:add Lisbon", "feat(): add Lisbon", "Feat: add Lisbon", "Revert Lisbon"])(
    "refuses %s",
    (subject) => {
      expect(check(commit(subject))).toEqual([expect.stringMatching(/abc1234.*Conventional Commit/)]);
    },
  );
});

describe("tests for code", () => {
  const code = "src/components/globe/globe.tsx";
  const reason = "Why.\n\n[auto] no test over a render test because WebGL can't run in jsdom";

  it.each([
    ["with a test in the same commit", [commit("fix: x", [code, "src/components/globe/globe.test.tsx"])]],
    ["with a browser test", [commit("feat: x", [code, "e2e/smoke.spec.ts"])]],
    ["with a test earlier on the branch", [commit("test: x", ["scripts/a.test.ts"]), commit("fix: x", ["scripts/a.ts"])]],
    ["with a stated reason", [commit("fix: x", [code], reason)]],
    ["with the owner's reason", [commit("fix: x", [code], reason.replace("auto", "user"))]],
    ["with a test in an .mts file", [commit("fix: x", ["scripts/a.mts", "scripts/a.test.mts"])]],
    ["that only changes an .mts config", [commit("fix: x", ["vite.config.mts"])]],
    ["that isn't a feature or fix", [commit("refactor: x", [code])]],
    ["that only changes page data", [commit("feat(travel): x", ["src/assets/data/travel-page.json"])]],
    ["that only changes config or types", [commit("fix: x", ["vite.config.ts", "src/vite-env.d.ts", "tsconfig.json"])]],
  ])("accepts a change %s", (_, commits) => {
    expect(check(...commits)).toEqual([]);
  });

  it.each([
    ["a fix without a test", [commit("fix: x", [code])]],
    ["a shell script without a test", [commit("feat: x", ["scripts/publish-site.sh"])]],
    ["a test that comes only later", [commit("fix: x", [code]), commit("test: x", ["scripts/a.test.ts"])]],
    ["the reason line left as a template", [commit("fix: x", [code], "[auto] no test over <test> because <reason>")]],
    ["a reason missing its because", [commit("fix: x", [code], "[auto] no test over a render test")]],
  ])("refuses %s", (_, commits) => {
    expect(check(...commits)).toEqual([expect.stringMatching(/abc1234.*no test/)]);
  });
});

describe("readCommits", () => {
  let repo: string;
  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], {
      cwd: repo,
      encoding: "utf8",
      stdio: "pipe",
    });
  const save = (subject: string, file: string) => {
    writeFileSync(join(repo, file), subject);
    git("add", "-A");
    git("commit", "-qm", subject);
  };

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "commit-rules-"));
    git("init", "-q", "-b", "base");
    save("chore: start", "old.test.ts");
    git("checkout", "-q", "-b", "topic");
  });
  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it("reads the branch's own commits, oldest first, without merges", () => {
    save("test: one", "one.test.ts");
    git("checkout", "-q", "base");
    save("chore: elsewhere", "elsewhere.ts");
    git("checkout", "-q", "topic");
    git("merge", "-q", "--no-edit", "base");
    save("fix: two", "two.ts");
    const commits = readCommits("base..topic", repo);
    expect(commits.map(({ subject, files }) => [subject, files])).toEqual([
      ["test: one", ["one.test.ts"]],
      ["fix: two", ["two.ts"]],
    ]);
  });

  it("reads file names git would quote", () => {
    save("fix: accents", "h\u00e9llo.ts");
    expect(readCommits("base..topic", repo)[0].files).toEqual(["h\u00e9llo.ts"]);
  });

  it("doesn't count a deleted test as a test", () => {
    git("rm", "-q", "old.test.ts");
    save("fix: x", "x.ts");
    expect(commitProblems(readCommits("base..topic", repo))).toHaveLength(1);
  });
});
