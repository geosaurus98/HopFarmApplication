# How the branches work

| Branch | What it holds | Where it runs |
|---|---|---|
| `main` | The live app workers use | nelsonlakeshops.netlify.app |
| `develop` | Your test site. Currently the redesign (same code as `feature-home-redesign`) | develop--nelsonlakeshops.netlify.app |
| `feature-home-redesign` | The redesign: home screens, H&S, Hazard Register, Policies, Visitors, Settings (Time Sheets and Leave are held back on `feature/timesheets`) | tested by pointing `develop` at it |
| `hotfix-…` (cut from `main`) | A fix for the live app, e.g. Jason's photo and Sample ID requests | tested on `develop` if wanted, then merged to `main` by pull request |

**Fixing the live app:** branch from `main`, fix, test, merge to `main` by pull request (one Netlify
credit), then merge `main` into `feature-home-redesign` so the redesign keeps the fix. Paste
`Api.gs` and `Setup.gs` into LIVE when the server changed.

**Working on the redesign:** commit to `feature-home-redesign`, then push the same commit to `develop`
to test it. To try a live-app fix on the test site first, point `develop` at the hotfix branch,
then point it back.

Commits are made under the owner's name; no extra Claude branch names are used.
