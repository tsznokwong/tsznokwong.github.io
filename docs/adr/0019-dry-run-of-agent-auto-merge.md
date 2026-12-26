# 0019. Automatic merging starts as a dry run

Status: accepted
Date: 2026-12-26
Provenance: user-directed (content and small changes are to merge themselves
after a review, the session posts its reviewer's verdict to start with, and the
owner reads wording a session chose); the other details are autonomous

## Context

The approved design lets content and small changes merge themselves. A mistake
in that logic would put a change live unseen, and two things it relies on were
unproven: that a cloud session can record a review on a commit, and that the
branch rules let a workflow's token merge.

## Decision

- **Report only.** `.github/workflows/agent-automerge.yml` has read permissions
  and no code that merges, over a switch that is off, because then no setting
  can turn it on by accident.
- **A script picks the lane** from the files a PR changes. Anything it doesn't
  recognise is large.
- **The review is a PR review comment** whose first line is
  `agent-review: approved`, posted by the owner's account for the exact commit
  that was read, over the commit status in the design. A cloud session was
  refused a status with a 403 and allowed a review (both tried on this change).
  GitHub ties either to one commit, so a later commit has no approval.
- **The session posts its reviewer's verdict,** over an independent reviewer in
  GitHub Actions, which would need a secret in this repo. The owner chose this
  to start with. An independent one comes before small changes merge themselves.
- **A posted review starts a report through a second workflow,**
  `agent-review-signal.yml`, which has no permissions and does nothing. When it
  completes, the dry run starts from `development`. A `pull_request_review`
  trigger on the dry run itself would run the PR's own copy.
  The first version used `pull_request_target`, which GitHub has blocked in
  public repos by default since 2026-12-02: its first run ended in
  `startup_failure`. Changed on 2026-12-26, over allowing that event in the
  repo's settings, because the block protects every other workflow too.
- **Wording a session chose waits for the owner,** unless it only fixes grammar
  or spelling. The dry run would have merged #378, a polish of the home page the
  owner hadn't read. Asked about it on 2026-12-26, they said: "I prefer seeing it
  before going live if anything greater than grammatical errors was made." This
  is read as covering wording. A fact the owner gave, such as a new city, still
  needs only their request, and so do the coordinates and colour a session looks
  up for it. The reviewer
  decides, through a third verdict, `agent-review: owner reads first`, over a
  rule in the script, because a script can't tell grammar from meaning.
- **It looks at every open PR on each run,** over working out which PR an event
  is about, because the events name it in different ways, or not at all.
- **It runs only what is on `development`,** never a PR's copy, so a PR can't
  loosen the rules that judge it. A manual run from another branch is skipped.
  It doesn't look into PRs by others or from forks.
- **It reads the required checks from the branch rules,** over a list in the
  script, because the two would drift apart.

## Consequences

- The owner still merges everything. Switching on needs its own PR and ADR,
  after three reports in a row that the owner agrees with. Each PR's Review
  section records its report and the owner's answer.
- The review shows which commit was approved, not that the review was
  independent: the session that wrote the change records it.
- Each report includes GitHub's own view of whether the PR could merge, which is
  a hint about the branch rules. Only a real merge proves it.
- For content and small changes, even a typo fixed after the review needs
  another look.
