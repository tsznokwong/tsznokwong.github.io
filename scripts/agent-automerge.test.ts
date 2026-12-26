// @vitest-environment node
import { describe, expect, it } from "vitest";
import { decide, evaluatePulls, reportLine, type Facts } from "./agent-automerge";

const required = [{ context: "test", integration_id: 1 }, { context: "CodeQL", integration_id: 2 }];
const run = (name: string, app: number, conclusion: string | null = "success") => ({ name, app: { id: app }, conclusion });
const data = { filename: "src/assets/data/travel-page.json", status: "modified", additions: 1, deletions: 0, patch: "+x" };
const facts = (over: Partial<Facts> = {}): Facts => ({
  draft: false,
  files: [data],
  changedFiles: 1,
  behindBy: 0,
  required,
  checkRuns: [run("test", 1), run("CodeQL", 2)],
  review: "approved",
  deployFailureOpen: false,
  ...over,
});

describe("decide", () => {
  it("merges a reviewed content change with green checks", () => {
    expect(decide(facts())).toEqual({ lane: "content", blockers: [], draft: false });
  });

  it.each<[string, Partial<Facts>, RegExp]>([
    ["a large change", { files: [{ ...data, filename: "package.json" }] }, /large.*package\.json/],
    ["a file list GitHub cut short", { changedFiles: 2 }, /1 of 2 files/],
    ["a check that failed", { checkRuns: [run("test", 1, "failure"), run("CodeQL", 2)] }, /test/],
    ["a check still running", { checkRuns: [run("test", 1, null), run("CodeQL", 2)] }, /test/],
    ["a check that was skipped", { checkRuns: [run("test", 1, "skipped"), run("CodeQL", 2)] }, /test/],
    ["a missing check", { checkRuns: [run("test", 1)] }, /CodeQL/],
    ["a check of the same name from another app", { checkRuns: [run("test", 9), run("CodeQL", 2)] }, /test/],
    ["one failure among two runs of a check", { checkRuns: [run("test", 1), run("test", 1, "failure"), run("CodeQL", 2)] }, /test/],
    ["no required checks at all", { required: [] }, /required checks/],
    ["no review", { review: undefined }, /no agent review/],
    ["a review that asked for changes", { review: "changes needed" }, /asked for changes/],
    ["wording the owner has to read", { review: "owner reads first" }, /owner reads the wording first/],
    ["a branch behind development", { behindBy: 2 }, /2 commits behind/],
    ["a broken site", { deployFailureOpen: true }, /deploy-smoke-failure/],
  ])("doesn't merge %s", (_, over, reason) => {
    const { blockers } = decide(facts(over));
    expect(blockers).toHaveLength(1);
    expect(blockers[0]).toMatch(reason);
  });
});

describe("reportLine", () => {
  it.each<[string, Partial<Facts>, RegExp]>([
    ["would merge", {}, /^#7 at aaaaaaa, content: would merge$/],
    ["is still a draft", { draft: true }, /^#7 at aaaaaaa, content: would merge once marked ready$/],
    ["would wait", { behindBy: 1, review: undefined }, /^#7 at aaaaaaa, content: would wait: .*no agent review.*; .*behind/],
  ])("says when a PR %s", (_, over, line) => {
    expect(reportLine(7, "a".repeat(40), decide(facts(over)))).toMatch(line);
  });
});

describe("evaluatePulls", () => {
  const sha = "a".repeat(40);
  const pull = (number: number, login: string, repo = "owner/site") => ({
    number, user: { login }, head: { sha, repo: { full_name: repo } },
  });
  const review = (verdict: string, over: object = {}) => ({
    user: { login: "owner" }, state: "COMMENTED", commit_id: sha, body: `agent-review: ${verdict}\r\n\nDetails.`, ...over,
  });
  const api = (pulls: object[], over: Record<string, unknown> = {}) => {
    const calls: string[] = [];
    const routes: Record<string, unknown> = {
      "pulls?state=open&base=development&per_page=100": pulls,
      "rules/branches/development": [{ type: "deletion" }, { type: "required_status_checks", parameters: { required_status_checks: required } }],
      "issues?labels=deploy-smoke-failure&state=open&per_page=1": [],
      "pulls/7": { head: { sha }, draft: true, changed_files: 1, mergeable_state: "clean" },
      "pulls/7/files?per_page=100": [data],
      [`compare/development...${sha}?per_page=1`]: { behind_by: 0 },
      [`commits/${sha}/check-runs?per_page=100`]: { total_count: 2, check_runs: [run("test", 1), run("CodeQL", 2)] },
      "pulls/7/reviews?per_page=100": [review("changes needed"), review("approved")],
      ...over,
    };
    const get = async (path: string) => {
      calls.push(path);
      if (!(path in routes)) throw new Error(`404 ${path}`);
      return routes[path];
    };
    return { get, calls };
  };

  it("reports the owner's PRs, using the newest review", async () => {
    const { get } = api([pull(7, "owner")]);
    expect(await evaluatePulls(get, "owner/site")).toEqual({
      lines: ["#7 at aaaaaaa, content: would merge once marked ready (GitHub says: clean)"], failed: false,
    });
  });

  it.each<[string, object[]]>([
    ["there is none", []],
    ["it was for an earlier commit", [review("approved", { commit_id: "b".repeat(40) })]],
    ["someone else wrote it", [review("approved", { user: { login: "someone" } })]],
    ["its author's account is gone", [review("approved", { user: null })]],
    ["it was dismissed", [review("approved", { state: "DISMISSED" })]],
    ["it only mentions the words", [review("x", { body: "Not yet agent-review: approved" }), review("x", { body: "Hm.\nagent-review: approved" })]],
    ["the verdict is unknown", [review("approved, mostly"), review("test")]],
    ["it has no text", [review("x", { body: null })]],
  ])("finds no agent review when %s", async (_, reviews) => {
    const { get } = api([pull(7, "owner")], { "pulls/7/reviews?per_page=100": reviews });
    expect((await evaluatePulls(get, "owner/site")).lines[0]).toMatch(/would wait: this commit has no agent review \(/);
  });

  it("keeps an approval when the owner comments after it", async () => {
    const { get } = api([pull(7, "owner")], { "pulls/7/reviews?per_page=100": [review("approved"), review("x", { body: "Thanks" })] });
    expect((await evaluatePulls(get, "owner/site")).lines[0]).toMatch(/content: would merge/);
  });

  it("holds wording until a later review approves it", async () => {
    const held = [review("approved"), review("owner reads first")];
    const line = async (reviews: object[]) =>
      (await evaluatePulls(api([pull(7, "owner")], { "pulls/7/reviews?per_page=100": reviews }).get, "owner/site")).lines[0];
    expect(await line(held)).toMatch(/would wait: the owner reads the wording first \(/);
    expect(await line([...held, review("approved")])).toMatch(/content: would merge/);
  });

  it("lets a later review overrule an approval", async () => {
    const { get } = api([pull(7, "owner")], { "pulls/7/reviews?per_page=100": [review("approved"), review("changes needed")] });
    expect((await evaluatePulls(get, "owner/site")).lines[0]).toMatch(/asked for changes/);
  });

  it("doesn't trust a list of reviews that may be cut short", async () => {
    const { get } = api([pull(7, "owner")], { "pulls/7/reviews?per_page=100": Array(100).fill(review("approved")) });
    expect(await evaluatePulls(get, "owner/site")).toEqual({ lines: [expect.stringMatching(/^#7: could not be read: .*reviews/)], failed: true });
  });

  it("never looks into PRs by others or from forks", async () => {
    const { get, calls } = api([pull(7, "someone"), pull(7, "owner", "owner/fork"), { ...pull(7, "owner"), head: { sha, repo: null } }]);
    const { lines } = await evaluatePulls(get, "owner/site");
    expect(lines).toEqual(Array(3).fill("#7: left alone, not the owner's PR from this repo"));
    expect(calls.filter((path) => path.startsWith("pulls/"))).toEqual([]);
  });

  it("holds everything while a deploy failure is open", async () => {
    const { get } = api([pull(7, "owner")], { "issues?labels=deploy-smoke-failure&state=open&per_page=1": [{ number: 1 }] });
    expect((await evaluatePulls(get, "owner/site")).lines[0]).toMatch(/would wait: .*deploy-smoke-failure/);
  });

  it("doesn't trust a list of checks that was cut short", async () => {
    const { get } = api([pull(7, "owner")], { [`commits/${sha}/check-runs?per_page=100`]: { total_count: 101, check_runs: [run("test", 1), run("CodeQL", 2)] } });
    expect(await evaluatePulls(get, "owner/site")).toEqual({ lines: [expect.stringMatching(/^#7: could not be read: .*101/)], failed: true });
  });

  it("doesn't judge a PR that got a new commit while it was read", async () => {
    const moved = { head: { sha: "b".repeat(40) }, draft: false, changed_files: 1, mergeable_state: "clean" };
    const { get, calls } = api([pull(7, "owner")], { "pulls/7": moved });
    expect(await evaluatePulls(get, "owner/site")).toEqual({ lines: [expect.stringMatching(/^#7: could not be read: .*new commit/)], failed: true });
    expect(calls[calls.length - 1]).toBe("pulls/7");
  });

  it("copes with a PR whose author's account is gone", async () => {
    const { get } = api([{ ...pull(8, "x"), user: null }, pull(7, "owner")]);
    expect((await evaluatePulls(get, "owner/site")).lines).toEqual([expect.stringMatching(/^#8: left alone/), expect.stringMatching(/^#7 at/)]);
  });

  it("says when there are more PRs than it read", async () => {
    const { lines } = await evaluatePulls(api(Array.from({ length: 100 }, (_, i) => pull(i + 100, "x"))).get, "owner/site");
    expect(lines[lines.length - 1]).toMatch(/first 100/);
  });

  it("says so when a PR can't be read, and goes on", async () => {
    const { get } = api([pull(8, "owner"), pull(7, "owner")]);
    const { lines, failed } = await evaluatePulls(get, "owner/site");
    expect(lines).toEqual([expect.stringMatching(/^#8: could not be read/), expect.stringMatching(/^#7 at aaaaaaa, content/)]);
    expect(failed).toBe(true);
  });

  it("says when there is nothing to look at", async () => {
    expect((await evaluatePulls(api([]).get, "owner/site")).lines).toEqual(["No open PRs."]);
  });
});
