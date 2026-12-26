# 0016. Build and publish production in separate jobs

Status: accepted
Date: 2026-12-25
Provenance: user-directed (the fix); the choices are autonomous

## Context

The deploy job put the `DEPLOY_KEY` token in the git config, then ran `npm ci`,
the build and `gh-pages`. Dependency code therefore ran beside a credential
that can push. ADR 0008 and ADR 0013 already keep the two apart for
auto-merge and previews; production was the exception.

## Decision

Build in a job without secrets, and publish the uploaded artifact from a fresh
runner that installs nothing, over one job with the token set later, because
anything a package leaves running or changes on disk would still be there.

Publish with a short git script (`scripts/publish-site.sh`) over the `gh-pages`
package, because the package would bring its own dependencies into the job that
holds the token.

Keep pushing to `main` with `DEPLOY_KEY` over `actions/deploy-pages`, which
needs no stored token, because that needs the Pages source changed in Settings
at the moment of the merge, and a mismatch stops deploys.

Keep `DEPLOY_KEY` over the workflow's own `GITHUB_TOKEN`, because GitHub
doesn't build Pages for a push made with that token.

Pin actions to commits in every job that holds a secret (deploy, preview,
Dependabot auto-merge) over version tags, because a tag can be moved to other
code. Dependabot still proposes updates to them.

## Consequences

- The live files are the ones built once from the merged commit. Before, the
  site was built twice in the same job.
- The script refuses a build without an `index.html`, so a failed build can't
  empty the site.
- The build is untrusted input to the publish job. The script also refuses one
  that contains `.git`, because its config could make git run commands beside
  the token, and ignores the runner's git config, whose Git LFS filter a build
  could switch on.
- The preview job still installs `wrangler` from npm beside the Cloudflare
  token. Its version is fixed, but not its dependencies.
- `npm run deploy` still publishes from a laptop with the owner's own git
  credentials.
- `DEPLOY_KEY` should hold a fine-grained token for this repository only
  (Contents: write). That is a change in Settings, not in code.
