// Picks a PR's lane from the files it changes (docs/sdlc.md §2). Anything not
// recognised here is large, so a gap in these rules costs a wait, not a mistake.

// A file as GitHub's "list pull request files" gives it.
export type ChangedFile = {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  patch?: string;
};

export type Lane = "content" | "small" | "large";
export type LaneResult = { lane: Lane; reasons: string[] };

const ROADMAP = "docs/roadmap.md";
const DATA = /^src\/assets\/data\/[^/]+\.json$/;
const CODE = /^src\/(components|containers|utils|types)\/.+\.tsx?$/;
const DOC = /^(README\.md|docs\/runbooks\/[^/]+\.md)$/;
const TEST = /\.(test|spec)\.tsx?$/;
// GitHub lists a submodule as a file, with only this line in its patch.
const SUBMODULE = /^[+-]Subproject commit /m;
// Only Known follow-ups has a third column holding a scope.
const FOLLOW_UP = /^[+-]\| .+ \| .+ \| (maintainer|owner) \|$/;

// Rows only added or only deleted: a patch with both could be changing a row's
// scope, which is the owner's call. The count catches a patch cut short.
const onlyFollowUps = ({ status, additions, deletions, patch }: ChangedFile): boolean => {
  const changes = (patch ?? "").split("\n").filter((line) => /^[+-]/.test(line));
  return (
    status === "modified" &&
    changes.length > 0 &&
    changes.length === additions + deletions &&
    (additions === 0 || deletions === 0) &&
    changes.every((line) => FOLLOW_UP.test(line))
  );
};

const whyNotSmall = ({ filename, status, deletions, patch }: ChangedFile): string | undefined => {
  const name = JSON.stringify(filename);
  if (!CODE.test(filename) && !DOC.test(filename)) return `${name} is outside the small lane`;
  if (status !== "added" && status !== "modified") return `${name} is ${status}`;
  if (SUBMODULE.test(patch ?? "")) return `${name} is a submodule`;
  if (TEST.test(filename) && deletions > 0) return `${name}: an existing test loses or changes a line`;
  return undefined;
};

export const changeLane = (all: readonly ChangedFile[]): LaneResult => {
  const files = all.filter((file) => !(file.filename === ROADMAP && onlyFollowUps(file)));
  if (files.length === 0) return { lane: "large", reasons: ["no files to judge"] };
  if (files.every(({ filename, status }) => DATA.test(filename) && status === "modified")) {
    return { lane: "content", reasons: [] };
  }
  const reasons = files.map(whyNotSmall).filter((reason) => reason !== undefined);
  const code = files.some(({ filename }) => CODE.test(filename) && !TEST.test(filename));
  const tested = files.some(({ filename, additions }) => TEST.test(filename) && additions > 0);
  if (code && !tested) reasons.push("changed code has no test");
  return { lane: reasons.length === 0 ? "small" : "large", reasons };
};
