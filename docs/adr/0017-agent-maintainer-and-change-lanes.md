# 0017. The agent is the maintainer, and changes ship in three lanes

Status: accepted
Date: 2026-12-26
Provenance: user-directed (roles, lanes and review); the details are autonomous

## Context

Most changes here are written by Claude sessions, but the repo said nothing
about how to make one. Rules lived in the owner's personal settings, which
cloud sessions don't have. Before #371, the PRs looked at recorded no independent
review, and what a session noticed beyond its task was lost when it ended.

The owner runs a written process on a private project and asked for one here,
scaled to this repo. The design is
`docs/superpowers/specs/2026-12-25-agentic-sdlc-design.md`.

## Decision

- **Rules in `CLAUDE.md`, steps in `docs/sdlc.md`,** over one file, because
  every session loads the first and needs the second only when shipping.
- **Two roles:** the owner decides and merges, and the agent maintains. It
  fixes or files what it notices, with at most two unasked PRs a session, over
  scheduled sessions that look for work (the owner's choice).
- **Three lanes, content, small and large,** over one process for everything,
  because most requests only add data, and a design for a city is waste.
- **A fresh, read-only reviewer agent reads every change,** including fixes
  made after its first review, except a typo or a fix the reviewer worded.
- **The owner merges every lane for now,** over switching on automatic merging
  with the docs, because the checks it would rely on don't exist yet. Turning
  it on gets its own ADR.

## Consequences

- A session, local or cloud, has the same rules.
- The reviewer is started by the session that wrote the change, so its
  independence is self-reported.
- Picking the lane is a judgement until a script does it.
- The docs can fall out of date. `docs/sdlc.md` §7 makes updating them part of
  each change.
