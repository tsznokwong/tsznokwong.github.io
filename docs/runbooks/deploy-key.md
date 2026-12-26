# Setting up or replacing the deploy token (`DEPLOY_KEY`)

For the owner. Use this when the token is about to expire, when it may have
leaked, or when the `deploy` job fails with a 401 or 403.

`DEPLOY_KEY` is an Actions secret holding a GitHub **personal access token**,
not an SSH key. Only the `deploy` job in `.github/workflows/deploy.yaml` reads
it, to push the built site to `main`. The workflow's own token can't replace
it, because GitHub doesn't build Pages for a push made with that token
(ADR 0016).

Never paste the token into a chat, an issue, a PR or a file.

## 1. Create the token

On GitHub, open your profile's **Settings → Developer settings → Personal
access tokens → Fine-grained tokens → Generate new token**:

| Field | Value |
|---|---|
| Token name | `tsznokwong.github.io deploy` |
| Resource owner | `tsznokwong` |
| Expiration | A date you will remember. Put a reminder a week before it: deploys fail once it expires |
| Repository access | **Only select repositories** → `tsznokwong.github.io` |
| Permissions → Repository | **Contents: Read and write**. GitHub adds **Metadata: Read-only** itself. Nothing else |

Copy the token. GitHub shows it once.

## 2. Save it

In this repository, open **Settings → Secrets and variables → Actions**, edit
the repository secret `DEPLOY_KEY`, and paste the token as its value. It
doesn't belong under **Dependabot** secrets: no Dependabot workflow uses it.

## 3. Test it

- **After a failed deploy:** open the failed Deployment run and choose
  **Re-run failed jobs**. The build is kept for 7 days. After that, use
  **Re-run all jobs**.
- **When replacing a working token:** the next merge to `development` is the
  test.

Then open the `deploy` job's **Publish to main** step:

| Last line | Meaning |
|---|---|
| `Published <commit> to main` | The token works |
| `The site already has this build` | Nothing was pushed, so this doesn't show that the token can write |
| An error with 401 or `Authentication failed` | The token is wrong, expired or revoked. Go back to step 1 |
| An error with 403 or `Write access to repository not granted` | The token is missing a permission or this repository. Edit it on GitHub: its value stays the same |

While the token is broken, the site stays on its last version.

## 4. Remove the old one

Once a run says `Published`, delete the old token on GitHub, unless something
else uses it. If it may have leaked, delete it straight away instead, and
accept that deploys fail until the new one is saved.
