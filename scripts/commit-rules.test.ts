// @vitest-environment node
import { describe, expect, it } from "vitest";
import { commitProblems, type Commit } from "./commit-rules";

const commit = (subject: string, files: string[] = [], body = ""): Commit => ({ sha: "abc1234", subject, body, files });
const check = (...commits: Commit[]) => commitProblems(commits);

describe("commit subjects", () => {
  it.each([
    "feat(travel): add Lisbon",
    "fix: correct a date",
    "ci!: drop a workflow",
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
    ["a reason missing its because", [commit("fix: x", [code], "[auto] no test over a render test")]],
  ])("refuses %s", (_, commits) => {
    expect(check(...commits)).toEqual([expect.stringMatching(/abc1234.*no test/)]);
  });
});
