# CrewDocket: live snapshot (recovered 2026-11-07)

The original source lives on Sam's home PC and was never pushed to GitHub.
This repo was rebuilt from what is deployed in Firebase project `crewdocket`:

| Folder | What it is | Editable source? |
|---|---|---|
| `functions/` | All 38 Cloud Functions, exact source as deployed 2026-10-20 (from `gcf-v2-sources-200178989458-us-central1`) | Yes |
| `site/` | crewdocket.com (hosting site `docket-landing`), released 2026-10-21 | Yes (plain HTML/CSS/JS) |
| `app-dist/` | app.crewdocket.com (hosting site `crewdocket`), built Vite bundle, released 2026-10-21 | No: minified build output, no source maps |
| `demo-dist/` | crewdocket-demo.web.app built bundle | No |
| `hosting-config/` | Rewrites/headers/redirects of each live release | Reference |

Secrets are NOT in this repo: `.env*` and `.secret.local` are gitignored. Real keys live in Google Secret Manager.

When the home PC is reachable, push its full source (it has the Svelte app source and tests) and treat this repo as a backup.
