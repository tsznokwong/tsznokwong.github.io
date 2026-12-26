# 0018. Biome, a page data test and commit rules run in CI

Status: accepted
Date: 2026-12-26
Provenance: user-directed (the owner approved the checks in the design); the
details are autonomous

## Context

The rules in `CLAUDE.md` were only written down. There was no linter. The pages
cast their JSON with `as`, so a misspelt city silently removed an arc from the
globe. Nothing checked commit messages, or that a fix came with a test. Letting
low-risk changes merge themselves later depends on checks that catch these.

## Decision

- **Biome as the linter, formatter off,** over ESLint, because it is one
  dependency, and over formatting too, because that would rewrite every file.
- **Only Biome's errors fail,** over failing on warnings, because fixing about
  80 existing ones, mostly type imports, `any` and unused parameters, would be a
  large unrelated diff.
- **Only TypeScript files are linted,** because the SVG rule asks for a title
  inside three artwork files, which are used as images and not inlined.
- **The page data rules are plain functions with a unit test,** over a schema
  library, because that would be another dependency for two files.
- **Commit rules cover each commit, not the PR title,** because the owner merges
  with merge commits. A `feat` or `fix` that changes code needs a test in it or
  earlier on the branch, or a line `[auto] no test over X because Y`.
- **All of it runs inside the existing `test` check,** over a new job, because
  `test` is already required before a merge.

## Consequences

- Of the 111 changes merged since August 2026, two would have failed: both type-only
  fixes that needed a stated reason.
- The commit check proves a test file changed, not that the test is any good.
  The reviewer judges that. It skips merge commits, so code changed inside a
  merge isn't seen.
- GitHub's own commit messages, such as "Update README.md", fail. Commits made on
  the website need a message typed in.
- A Biome update that turns a rule into an error fails its Dependabot PR, which
  then waits instead of merging itself.
- `home-page.json` has no rules yet.
