# Setting up or replacing the deploy token (`DEPLOY_KEY`)

For the owner. Use this when the token is about to expire, when it may have
leaked, or when the **Publish to main** step fails because git couldn't log in
or was refused (the messages are in step 3).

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

- **After a failed deploy:** open the **newest** Deployment run. If it is the
  failed one, choose **Re-run failed jobs**. The build is kept for 7 days. After
  that, use **Re-run all jobs**.
- **Never re-run an older run.** Several can fail while the token is broken, and
  each publishes its own commit, so an older one would put an old version of the
  site live and still pass.
- **When replacing a working token,** or if the newest run didn't fail: the next
  merge to `development` is the test.

Then open the `deploy` job's **Publish to main** step:

| Message | Meaning |
|---|---|
| `Published <commit> to main` | The token works |
| `The site already has this build` | Nothing was pushed, so this doesn't show that the token can write |
| `could not read Username for 'https://github.com'`, or `Authentication failed` | The token is wrong, expired, revoked or not saved. Go back to step 1 |
| `The requested URL returned error: 403`, or `Write access to repository not granted` | The token is missing a permission or this repository. Edit it on GitHub: its value stays the same |

While the token is broken, the site stays on its last version. Once a deploy
works, close the open `deploy-smoke-failure` issue.

## 4. Remove the old one

Once a run says `Published`, delete the old token on GitHub, unless something
else uses it. If it may have leaked, delete it straight away instead, and
accept that deploys fail until the new one is saved.
