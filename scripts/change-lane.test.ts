// @vitest-environment node
import { describe, expect, it } from "vitest";
import { changeLane, type ChangedFile } from "./change-lane";

const file = (filename: string, over: Partial<ChangedFile> = {}): ChangedFile => ({
  filename, status: "modified", additions: 3, deletions: 0, patch: "@@ -1 +1,3 @@\n+x", ...over,
});
const travel = file("src/assets/data/travel-page.json", { deletions: 2 });
const globe = file("src/components/globe/globe.tsx", { deletions: 5 });
const globeTest = file("src/components/globe/globe.test.tsx");
const roadmap = (...lines: string[]) =>
  file("docs/roadmap.md", {
    patch: ["@@ -20,3 +20,3 @@", ...lines].join("\n"),
    additions: lines.filter((line) => line.startsWith("+")).length,
    deletions: lines.filter((line) => line.startsWith("-")).length,
  });
const row = "| A gap | `src/x.ts` | maintainer |";

describe("changeLane", () => {
  it.each<[string, string, ChangedFile[]]>([
    ["content", "page data", [travel]],
    ["content", "two data files", [travel, file("src/assets/data/home-page.json")]],
    ["content", "page data and a new follow-up row", [travel, roadmap(` | Old | x | owner |`, `+${row}`)]],
    ["small", "a fix with its test", [globe, globeTest]],
    ["small", "a fix with a new test file", [globe, file("src/utils/a.test.ts", { status: "added" })]],
    ["small", "a new code file with a test", [file("src/utils/a.ts", { status: "added" }), file("src/utils/a.test.ts", { status: "added" })]],
    ["small", "a test alone", [globeTest]],
    ["small", "the README and a runbook", [file("README.md", { deletions: 4 }), file("docs/runbooks/deploy-key.md")]],
    ["small", "a fix that closes its follow-up row", [globe, globeTest, roadmap(`-${row}`)]],
  ])("%s: %s", (lane, _, files) => {
    expect(changeLane(files)).toEqual({ lane, reasons: [] });
  });

  it.each<[string, ChangedFile[], RegExp]>([
    ["no files", [], /no files/],
    ["only follow-up rows", [roadmap(`+${row}`)], /no files/],
    ["page data mixed with code", [travel, globe, globeTest], /travel-page\.json/],
    ["a new data file", [file("src/assets/data/new.json", { status: "added" })], /new\.json/],
    ["a deleted data file", [file("src/assets/data/home-page.json", { status: "removed" })], /home-page\.json/],
    ["code without a test", [globe], /no test/],
    ["code with only a shortened test", [globe, file("src/components/globe/globe.test.tsx", { additions: 0, deletions: 1 })], /existing test/],
    ["an existing test that loses a line", [globe, file("src/components/globe/globe.test.tsx", { deletions: 1 })], /existing test/],
    ["a deleted file", [file("src/utils/a.ts", { status: "removed" }), globeTest], /removed/],
    ["a renamed file", [file("src/utils/b.ts", { status: "renamed" }), globeTest], /renamed/],
    ["the theme", [file("src/assets/theme/index.ts"), globeTest], /theme/],
    ["styling", [file("src/index.css")], /index\.css/],
    ["a stylesheet beside a component", [file("src/components/globe/globe.css")], /globe\.css/],
    ["an image", [file("src/assets/images/a.svg")], /a\.svg/],
    ["a dependency", [file("package.json")], /package\.json/],
    ["a workflow", [file(".github/workflows/test.yml")], /test\.yml/],
    ["a script", [file("scripts/a.ts"), file("scripts/a.test.ts")], /scripts/],
    ["the rules", [file("CLAUDE.md")], /CLAUDE\.md/],
    ["the process", [file("docs/sdlc.md")], /sdlc\.md/],
    ["a browser test", [globe, file("e2e/smoke.spec.ts")], /smoke\.spec/],
    ["the test setup", [file("src/setupTests.ts")], /setupTests/],
    ["a path that only looks allowed", [file("docs/README.md"), file("x/src/utils/a.ts")], /docs\/README/],
    ["a roadmap edit that isn't a follow-up row", [travel, roadmap("+1. **Do this next**")], /roadmap/],
    ["a follow-up row that hides another roadmap edit", [travel, roadmap(`+${row}`, "+1. **Do this next**")], /roadmap/],
    ["a row in another roadmap table", [travel, roadmap("+| Shipped it | ADR 0001 |")], /roadmap/],
    ["a follow-up row whose scope is changed", [travel, roadmap("-| A gap | x | owner |", "+| A gap | x | maintainer |")], /roadmap/],
    ["a roadmap patch that was cut short", [travel, { ...roadmap(`+${row}`), additions: 50 }], /roadmap/],
    ["an existing .spec file that loses a line", [globe, globeTest, file("src/utils/b.spec.ts", { deletions: 40 })], /existing test/],
    ["code whose only test change adds nothing", [globe, file("src/utils/a.test.ts", { additions: 0 })], /no test/],
    ["a data file in a subfolder", [file("src/assets/data/old/x.json")], /old/],
    ["a data path inside another folder", [file("x/src/assets/data/a.json")], /x\/src/],
    ["a code path inside another folder", [file("x/src/utils/a.ts"), globeTest], /x\/src/],
    ["a submodule", [file("src/utils/lib.ts", { status: "added", patch: "@@ -0,0 +1 @@\n+Subproject commit abc" }), globeTest], /submodule/],
    ["a roadmap edit GitHub sent no patch for", [travel, file("docs/roadmap.md", { patch: undefined })], /roadmap/],
    ["a renamed roadmap", [travel, { ...roadmap(`+${row}`), status: "renamed" }], /roadmap/],
  ])("large: %s", (_, files, reason) => {
    const result = changeLane(files);
    expect(result.lane).toBe("large");
    expect(result.reasons.join("\n")).toMatch(reason);
  });
});
