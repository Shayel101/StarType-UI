# StarType

[Investigation workspace setup, archive connections and phase audit](INVESTIGATION-AUDIT.md)

A local-first stellar research workspace with three themes, interactive light-curve diagnostics, a persistent AI side panel, multi-format uploads and evidence review.

## Run locally

Use Node.js 22.19 or newer. The deployment workflow uses Node 22.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. For a production check, run `npm run build` followed by `npm run preview`. Run `npm test` for the scientific, parser and API boundary checks.

## What works immediately

- Gradient, dark and white themes through an icon menu with a hover label.
- Compact draggable Astropedia button with a right-side panel; Alt + arrow keys also reposition the button.
- Mission collaboration diagram and a Share button in the top-right header.
- Interactive phase folding, raw photometry, Lomb–Scargle period search and phase-bin residuals. Plot controls support zoom, pan, hover and PNG export.
- CSV, TSV, TXT, JSON and scalar FITS binary-table uploads, plus ZIP archives of those formats.
- Persistent datasets in IndexedDB, review decisions in browser storage, and export/import of a research bundle with a SHA-256 checksum.
- Local assistant commands such as “Set period to 2.0542 days” and “Show the periodogram”. The local tool mode is labeled in the panel.
- Google/email account UI and the Supabase integration code. Live authentication requires configuration below.
- A Cloudflare Worker for an authenticated AI assistant. Live AI requires configuration below.

The PMS, EB and EB–PMS light curves and their displayed scores are synthetic demonstrations. The EB example does not imply youth; PMS variability alone does not establish evolutionary state. New uploads remain unclassified. This interface computes exploratory diagnostics and does not contain trained V/M/E or PMS research models. The source-reported benchmark metrics are distinct from uploaded target results.

The Gaia DR3 project under **Your projects** is a catalog-summary demonstration. It shows 1,291,929 HR23 membership rows, 21,375 PMS assignments from a development subset, and a separate user-supplied count of 127 EB–PMS candidates. These are different selection scopes, not loaded light-curve measurements or confirmed stellar classifications. The six-cell summary on analysis and results pages combines verdict, samples, unflagged observations, time baseline, trial period and quality flags in one row; narrower screens scroll that row horizontally.

## Deploy to GitHub Pages

1. Create an empty GitHub repository, for example `StarType-UI`.
2. From this folder, create your first commit and connect the repository. Replace `YOUR_USERNAME` before running these commands.

```sh
git add .
git commit -m "Build StarType research workspace"
git remote add origin https://github.com/YOUR_USERNAME/StarType-UI.git
git push -u origin main
```

3. In the GitHub repository, open **Settings → Pages → Build and deployment** and select **GitHub Actions** as the source.
4. Open **Actions → Deploy StarType to GitHub Pages**. Run the workflow manually if the initial push happened before Pages was enabled. Wait for both build and deploy to succeed.
5. Open the deployment URL reported by the workflow, normally `https://YOUR_USERNAME.github.io/StarType-UI/`.

Subsequent pushes to `main` update the website. Vite uses a relative asset base and hash navigation so project-repository URLs and page refreshes work without a routing server. Commit `package-lock.json`. The workflow runs `npm ci`, the tests and the production build before deployment.

The interface and local diagnostics work with the three integration variables left empty. Enable accounts and AI using the following steps, then rerun the workflow because Vite variables are embedded at build time.

## Enable Google and email accounts

1. Create a Supabase project. In Authentication, enable email/password sign-in and email confirmation. Configure a production SMTP service for reliable mail delivery.
2. In **Authentication → URL Configuration**, set the Site URL to the complete GitHub Pages address including the repository path and trailing slash. Add that same address to the redirect allowlist. For local development, also add `http://127.0.0.1:5173/`.
3. To enable Google, create a Google OAuth web application. Use the Supabase callback URL shown in the Google provider settings as the authorized redirect URI. Enter the Google client ID and client secret into Supabase and enable the provider.
4. In GitHub **Settings → Secrets and variables → Actions → Variables**, create these repository variables.

| Variable                 | Value                                       |
| ------------------------ | ------------------------------------------- |
| `VITE_SUPABASE_URL`      | Your Supabase project URL                   |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable key or legacy anon key |
| `VITE_AI_ENDPOINT`       | Leave empty until the Worker is deployed    |

For local development, copy `.env.example` to `.env.local` and fill the same values. Restart Vite after changing environment values.

Use the publishable/anon key in the browser. Keep the Supabase service-role key, Google client secret and OpenAI API key out of all `VITE_` variables and out of Git. Account creation, confirmation, email/password login, Google login, logout and password recovery are implemented. Real provider callbacks require your account configuration and should be tested on the final deployment URL.

## Enable the AI assistant

GitHub Pages hosts the static interface. The included Cloudflare Worker handles authenticated AI requests and keeps the OpenAI key on the server.

1. Sign in to Cloudflare using `npx wrangler login`.
2. Edit `server/wrangler.jsonc`. Set `ALLOWED_ORIGINS` to your actual origins, separated by commas. For a repository hosted at `https://YOUR_USERNAME.github.io/StarType-UI/`, the origin is `https://YOUR_USERNAME.github.io`, without the repository path. Add localhost origins only if needed.
3. Set `OPENAI_MODEL` to a model your OpenAI project can use that supports Responses structured output. The provided default is `gpt-4.1-mini`.
4. Store these values through Wrangler’s secret prompts.

```sh
npx wrangler secret put OPENAI_API_KEY --config server/wrangler.jsonc
npx wrangler secret put SUPABASE_URL --config server/wrangler.jsonc
npx wrangler secret put SUPABASE_ANON_KEY --config server/wrangler.jsonc
npm run ai:deploy
```

5. Set the GitHub repository variable `VITE_AI_ENDPOINT` to the returned Worker URL plus `/api/chat`, such as `https://startype-ai.YOUR_SUBDOMAIN.workers.dev/api/chat`.
6. Run the GitHub Pages workflow again. Sign in, open Star analysis and ask the AI a question.

The endpoint verifies the bearer session with Supabase, checks the origin, limits request size and permits ten requests per minute per user per Cloudflare location. This rate limit is approximate. Configure your OpenAI project’s usage controls as appropriate. Requests send the displayed analysis summary and up to six recent conversation messages. Raw uploaded files are retained in the browser. The model can suggest a trial-period action only through a constrained response schema.

For local Worker development, use `npm run ai:dev` and place local values in the ignored file `server/.dev.vars`. Point `.env.local` at the local `/api/chat` endpoint. The production secrets must also be configured separately.

## Data formats and numerical meaning

- Time must be numeric and expressed in days. This app preserves the input reference, for example BTJD or MJD. It does not convert time standards.
- Flux must be linear flux. Magnitude columns require conversion before import.
- Column aliases include `TIME`, `BTJD`, `BJD`, `JD`, `MJD`, `FLUX`, `PDCSAP_FLUX`, `SAP_FLUX`, `FLUX_ERR` and `QUALITY`. A zero quality value is treated as usable. Missing or invalid values in a supplied quality column are flagged as unknown (`-1`); when the entire quality column is absent, all points remain eligible for exploration.
- FITS support reads scalar columns in standard binary tables, with big-endian numerical decoding and TSCAL/TZERO handling. Image cubes, variable-length arrays and vector light curves require preprocessing.
- Maximum upload size is 20 MB per file and 50,000 valid measurements per light curve. ZIP archives allow 25 supported entries and 50 MB expanded. Failed archive validation does not import a partial archive.
- Normalization divides by the median flux. The plotted curve uses median phase bins. Residuals subtract the nearest bin, and represent an exploratory diagnostic rather than a fitted physical model.
- The periodogram uses a mean-subtracted, phase-shifted classical Lomb–Scargle calculation on a uniform frequency grid. Searches use at most 2,500 uniformly selected observations, with the count displayed. This can affect sensitivity and aliases. Power is a diagnostic score, not a class probability or false-alarm probability. Research conclusions need a validated pipeline.
- Research-bundle checksums cover JSON serialization of the payload before the `sha256` field. Import verifies that checksum. The checksum supports integrity, not identity or authenticity.

## Enable shared projects

Shared projects use the same Supabase project as authentication. The interface code and database migration are included; the migration must be installed before multiple accounts can share data.

1. Configure Google/email accounts and the two Supabase frontend variables as described above.
2. Open the Supabase SQL editor and run [`supabase/collaboration.sql`](supabase/collaboration.sql). It creates four `startype_` tables, membership-based row-level security, protected database functions and the Realtime publication entry. The migration can be rerun.
3. In Supabase Realtime settings, verify `public.startype_projects` belongs to the `supabase_realtime` publication. Project metadata changes trigger a fresh authorized read of the full document. The app also checks every 15 seconds while visible and when the window regains focus.
4. Rebuild the site after setting frontend variables. Sign in, select a target, click **Share → Create with current target** and name the project. This publishes that target, period/epoch and review into the shared project. Other local datasets remain on your device.
5. Open **Share** again, choose Editor or Viewer, and create an invitation link. Send it to the intended collaborator yourself. Each invitation is usable once, expires after seven days and requires sign-in before acceptance. Unused links can be revoked. Owners can remove members.
6. Editors can import additional targets, adjust trial periods and edit reviews. Click **Save project** to synchronize the changes. **Save review** also saves the shared project. Viewers can inspect plots and export but cannot update the shared record.
7. Verify the deployed setup with two separate accounts/browser profiles: accept an invitation, save from one account and observe the update in the other. Confirm Viewer access rejects writes and membership removal blocks subsequent reads.

Collaboration synchronizes saved revisions. Typing remains a local draft until saved; there is no character-by-character co-editing or automatic merge. If two editors work from the same revision, the second save is rejected instead of overwriting the first. Use **Share → Export a separate copy → Download full project draft**, then **Load latest** and reconcile the changes. A project draft can be restored through Upload data; imported datasets receive new identifiers to avoid replacing existing targets.

Each shared project supports 25 datasets and a maximum 4 MB JSON document. Files are validated before import, but a large imported dataset may need reduction before cloud saving. Project data and reviews become available to all project members. Revocation prevents future reads; it cannot erase copies a member already downloaded. Invitation links should be sent privately. Member labels use the portion of the account email before `@`.

Local workspace datasets remain in IndexedDB and local reviews remain in browser storage. **Local workspace** leaves the shared project and restores those local datasets. Shared project drafts stay in the current tab until saved or exported; the browser warns before leaving with unsaved changes. Sign-out removes the shared workspace from view. Export a draft before signing out if you need to keep unsaved edits.

The database integration uses [Supabase database functions](https://supabase.com/docs/guides/database/functions) and [Realtime Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes). Tests execute the migration and permission checks in embedded PostgreSQL. Hosted Supabase Realtime, OAuth and a two-account browser session still need validation on your configured deployment.

## Project structure

- `src/main.js` — views, navigation and user interactions
- `src/style.css` — responsive layout and all themes
- `src/science.js` / `src/period.worker.js` — numerical diagnostics and background period search
- `src/files.js` — upload validation and parsers
- `src/auth.js` — account integration
- `src/plots.js` — interactive plots
- `src/storage.js` — local persistence
- `src/collaboration.js` — projects, invitations, synchronization and conflict handling
- `src/project-state.js` — shared document validation
- `src/ui-controls.js` — appearance menu and draggable Astropedia
- `supabase/collaboration.sql` — collaboration schema, permissions and database functions
- `tests/collaboration.test.js` — PostgreSQL access and revision tests
- `server/worker.js` — authenticated AI endpoint
- `.github/workflows/deploy.yml` — Pages deployment

## Deployment troubleshooting

- Blank page or missing assets — confirm GitHub Pages uses Actions, the uploaded artifact is `dist`, and the workflow succeeds. Use the repository URL with a trailing slash.
- Authentication does not return to the app — make the Supabase redirect allowlist match the complete deployed repository URL.
- Google login fails — verify the Google OAuth callback against the exact Supabase callback, and check Google test-user access if your OAuth app is in testing.
- Configuration appears unchanged — rerun the build/deployment after changing `VITE_` repository variables.
- AI returns 401 — sign in again and confirm the frontend and Worker use the same Supabase project.
- AI returns 403 — check `ALLOWED_ORIGINS`, including scheme and host.
- AI returns 503 — verify all three Worker secrets, the model setting and the rate-limit binding.
- Browser storage is unavailable or full — download a research bundle before leaving the page.

## References and assets

Deployment and integration guidance follows [Vite’s GitHub Pages guide](https://vite.dev/guide/static-deploy), [Supabase Google authentication](https://supabase.com/docs/guides/auth/social-sign-in/auth-google), [Cloudflare Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/) and [Cloudflare rate limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/).

Scientific scope and study counts come from the supplied StarType presentations. The binary background is an artist’s illustration carried over from the local presentation project. The StarType mark is an original SVG. Inter and DM Sans are bundled locally through Fontsource, with system fallbacks.

### Project-first navigation (2026-11-29)

Create projects from Mission. Projects lists three synthetic light-curve demos, the Gaia DR3 catalog-summary demo under Your projects, local research work, and team projects linked to the signed-in account. Inside a project, Import data sits immediately before Discuss with Astropedia; it supports additional files and separate reimports without overwriting the original measurements. The sidebar contains analysis, evaluation, trash and account. History and Share belong to the project toolbar.

Local project cards have icon controls for renaming and archiving. Archived projects can be restored from Projects; archiving does not delete research data. Shared project ownership and member management remain in Share. The cursor-responsive decorative galaxy stays behind content and is disabled for reduced-motion preferences.

Re-run `supabase/collaboration.sql` when upgrading an existing deployment to enable the retained shared-project history table. Browser-local operation does not require Supabase; authenticated synchronization does. Hosted authentication and live multi-user behavior require deployment credentials and were not verified against a hosted service in this revision.
