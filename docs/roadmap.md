# Roadmap

What comes next, in the owner's order. Content updates aren't listed here: git
history has them. How rows are added and removed is in `docs/sdlc.md` §7 and §8.

## Next

The agentic SDLC, designed in
`docs/superpowers/specs/2026-12-25-agentic-sdlc-design.md`:

1. **Checks:** one `npm run check` command, a linter, a test of the page data,
   and commit rules in CI.
2. **Dry run:** a script that picks each PR's lane, a recorded review, and a
   workflow that only reports what it would merge.
3. **Switch on** automatic merging for content, then for small changes.
4. **Optional:** screenshots of the home and journey pages, before against
   after, on each PR.

## Known follow-ups

| What | Evidence | Scope |
|---|---|---|
| The home, journey and travel pages have no unit tests of their own | `src/containers/home-page/home-page.tsx`, `src/containers/travel-page/travel-page.tsx`, `src/containers/journey-page/journey-page.tsx` | maintainer |
| Browser tests need a throwaway config in a cloud session. A setting for the browser's path would remove it | `playwright.config.ts` | owner |
| `typescript` is listed in both `dependencies` and `devDependencies` | `package.json` | owner |
| Vite warns that its config won't load under a future default, because the package isn't marked as ES modules | `vite.config.ts` | owner |

## Shipped

Large changes since the agentic SDLC began. Earlier ones are in `docs/adr/`.

| What | Described in |
|---|---|
| Production builds and publishes in separate jobs | ADR 0016 |
| The written process: `CLAUDE.md`, `docs/sdlc.md`, this file, the PR template | ADR 0017 |
