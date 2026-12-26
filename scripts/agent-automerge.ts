import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { apiUrl } from "./api-url.ts";
import { type ChangedFile, changeLane, type Lane } from "./change-lane.ts";

// Dry run (ADR 0019): says what would merge itself, and merges nothing.

type RequiredCheck = { context: string; integration_id?: number };
type CheckRun = { name: string; app: { id: number }; conclusion: string | null };

type Verdict = "approved" | "changes needed" | "owner reads first";

export type Facts = {
  draft: boolean;
  files: ChangedFile[];
  changedFiles: number;
  behindBy: number;
  required: RequiredCheck[];
  checkRuns: CheckRun[];
  review?: Verdict;
  deployFailureOpen: boolean;
};

export type Decision = { lane: Lane; blockers: string[]; draft: boolean };

// The first line of the PR review a session posts (docs/sdlc.md §5). A commit
// status would say it better, but cloud sessions can't set one (ADR 0019).
const VERDICT = /^agent-review: (approved|changes needed|owner reads first)\r?(\n|$)/;
const FAILURE_LABEL = "deploy-smoke-failure";

export const decide = (facts: Facts): Decision => {
  const { files, changedFiles, required, checkRuns, behindBy } = facts;
  const { lane, reasons } = changeLane(files);
  const blockers: string[] = [];
  if (files.length !== changedFiles) {
    blockers.push(`GitHub listed only ${files.length} of ${changedFiles} files`);
  }
  if (lane === "large") blockers.push(`large, so the owner merges it (${reasons.join("; ")})`);
  if (required.length === 0) blockers.push("found no required checks");
  for (const { context, integration_id } of required) {
    const runs = checkRuns.filter(({ name, app }) => name === context && app.id === integration_id);
    if (runs.length === 0 || runs.some(({ conclusion }) => conclusion !== "success")) {
      blockers.push(`check "${context}" has not passed`);
    }
  }
  if (!facts.review) blockers.push("this commit has no agent review");
  if (facts.review === "changes needed") blockers.push("the agent review asked for changes");
  if (facts.review === "owner reads first") blockers.push("the owner reads the wording first");
  if (behindBy > 0) blockers.push(`${behindBy} commits behind development`);
  if (facts.deployFailureOpen) blockers.push(`a ${FAILURE_LABEL} issue is open`);
  return { lane, blockers, draft: facts.draft };
};

export const reportLine = (number: number, sha: string, { lane, blockers, draft }: Decision): string => {
  const verdict =
    blockers.length > 0
      ? `would wait: ${blockers.join("; ")}`
      : `would merge${draft ? " once marked ready" : ""}`;
  return `#${number} at ${sha.slice(0, 7)}, ${lane}: ${verdict}`;
};

// `path` is relative to the repository's endpoint.
export type GitHubGet = (path: string) => Promise<unknown>;

type Pull = {
  number: number;
  user: { login: string } | null;
  head: { sha: string; repo: { full_name: string } | null };
};
type PullDetail = { head: { sha: string }; draft: boolean; changed_files: number; mergeable_state: string };
type Rule = { type: string; parameters?: { required_status_checks?: RequiredCheck[] } };
type Review = { user: { login: string } | null; state: string; commit_id: string | null; body: string | null };

// GitHub lists reviews oldest first, and keeps the commit each was written for.
const newestVerdict = (reviews: Review[], owner: string, sha: string): Verdict | undefined =>
  reviews
    .filter(({ user, state, commit_id }) => user?.login === owner && state === "COMMENTED" && commit_id === sha)
    .map(({ body }) => VERDICT.exec(body ?? "")?.[1] as Verdict | undefined)
    .filter((verdict) => verdict !== undefined)
    .pop();

const pullFacts = async (get: GitHubGet, { number, head }: Pull, owner: string) => {
  const [files, compare, checks, reviews] = await Promise.all([
    get(`pulls/${number}/files?per_page=100`) as Promise<ChangedFile[]>,
    get(`compare/development...${head.sha}?per_page=1`) as Promise<{ behind_by: number }>,
    get(`commits/${head.sha}/check-runs?per_page=100`) as Promise<{ total_count: number; check_runs: CheckRun[] }>,
    get(`pulls/${number}/reviews?per_page=100`) as Promise<Review[]>,
  ]);
  if (checks.total_count !== checks.check_runs.length) {
    throw new Error(`GitHub listed only ${checks.check_runs.length} of ${checks.total_count} checks`);
  }
  if (reviews.length === 100) throw new Error("it has too many reviews to read at once");
  // Read last: the files come from the PR, not from a commit, so a push in
  // between would mix one commit's files with another's review.
  const detail = (await get(`pulls/${number}`)) as PullDetail;
  if (detail.head.sha !== head.sha) throw new Error("it got a new commit meanwhile");
  return {
    mergeableState: detail.mergeable_state,
    draft: detail.draft,
    files,
    changedFiles: detail.changed_files,
    behindBy: compare.behind_by,
    checkRuns: checks.check_runs,
    review: newestVerdict(reviews, owner, head.sha),
  };
};

export const evaluatePulls = async (
  get: GitHubGet,
  repository: string,
): Promise<{ lines: string[]; failed: boolean }> => {
  const owner = repository.split("/")[0];
  const [pulls, rules, failures] = await Promise.all([
    get("pulls?state=open&base=development&per_page=100") as Promise<Pull[]>,
    get("rules/branches/development") as Promise<Rule[]>,
    get(`issues?labels=${FAILURE_LABEL}&state=open&per_page=1`) as Promise<unknown[]>,
  ]);
  const required = rules.flatMap(({ parameters }) => parameters?.required_status_checks ?? []);
  const lines: string[] = [];
  let failed = false;
  for (const pull of pulls) {
    if (pull.user?.login !== owner || pull.head.repo?.full_name !== repository) {
      lines.push(`#${pull.number}: left alone, not the owner's PR from this repo`);
      continue;
    }
    try {
      const { mergeableState, ...facts } = await pullFacts(get, pull, owner);
      const decision = decide({ ...facts, required, deployFailureOpen: failures.length > 0 });
      // Printed to learn whether the branch rules would let this token merge.
      lines.push(`${reportLine(pull.number, pull.head.sha, decision)} (GitHub says: ${mergeableState})`);
    } catch (error) {
      failed = true;
      lines.push(`#${pull.number}: could not be read: ${String(error)}`);
    }
  }
  if (pulls.length === 100) lines.push("Only the first 100 open PRs were read.");
  return { lines: lines.length > 0 ? lines : ["No open PRs."], failed };
};

const main = async (): Promise<void> => {
  const { GITHUB_REPOSITORY: repository, GITHUB_TOKEN: token, GITHUB_STEP_SUMMARY: summary } = process.env;
  if (!repository || !token) throw new Error("GITHUB_REPOSITORY and GITHUB_TOKEN have to be set");
  const get: GitHubGet = async (path) => {
    const response = await fetch(apiUrl(`https://api.github.com/repos/${repository}`, path), {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${path}`);
    return response.json();
  };
  const { lines, failed } = await evaluatePulls(get, repository);
  console.log(lines.join("\n"));
  if (summary) {
    const list = lines.map((line) => `- ${line}`).join("\n");
    appendFileSync(summary, `### Dry run: nothing is merged\n\n${list}\n`);
  }
  if (failed) process.exitCode = 1;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(String(error));
    process.exitCode = 1;
  });
}
