# StarType investigation workspace

## Run locally

Use Node 22.19+ and Python 3.13. The desktop checkout already has an isolated .venv. For a fresh clone run these commands in the project folder.

```sh
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r server/requirements.txt
```

Start `npm run archive` in one terminal and `npm run dev` in another. Open the URL printed by Vite. The API listens on 127.0.0.1 port 8000. The default allowed origins include 127.0.0.1 ports 5173 and 5174 and localhost port 5173. Override STARTYPE_ORIGINS with a comma-separated list if needed.

Open a project and use Import data → PREMISE → Suggest review targets. Select a record and Find observations. Inspect the Gaia field, pick a source, then choose a compatible TESS sector. A match is provisional. The service uses catalogue coordinates without propagating proper motion. The 60 arcsec cone is capped at 50 Gaia sources and the TESS search at 100 standard-cadence SPOC observations within 10 arcsec. No automatic association or contamination verdict is made. Existing project limits of 25 datasets and 4 MiB per project snapshot still apply.

The local launcher detects ~/Desktop/PREMISE/results/ensemble-apply-3. STARTYPE_RUN can instead point at a compatible directory with predictions.parquet and provenance.json. STARTYPE_CATALOG optionally points to a local Parquet file with source_id, ra and dec. Search with Local followed by an ID. Do not commit research files. The Gaia DR3 aggregate demo remains separate.

## Audit findings

1. **Search and evidence.** Source identifiers use strings. Adjacent 19-digit IDs stayed distinct. Mixed-source imports are rejected. Quality flags missing from input are labelled unavailable. Existing demo flags were verified in the browser at 14 of 1,800.
2. **Comparisons.** Tested negative cycle indices, alias factors, quality filtering and missing colours. In the browser, Astropedia → Odd vs even opened both profiles. Phase bins are exploratory. Pair comparisons require compatible epochs and time systems. For raw versus corrected comparisons supply both reductions separately. The sky view shows projected offsets and the colour–magnitude view uses apparent G without extinction correction.
3. **Archives.** Live Gaia lookup returned Gaia DR3 2939201598469307392 near (100.1, −20.3). A separate public MAST test at (330.7949, 18.8843) retrieved TIC 420814525 sector 56, observation 97942919. The app parser accepted 18,792 PDCSAP_FLUX measurements with quality and errors. Fast cadence exceeded the supported scope and is excluded. DuckDB lookup passed with a fixture. SIMBAD and VizieR clients failed live access with HTTP 404. Mirror attempts returned 503 or timed out. SIMBAD, AllWISE, 2MASS, ZTF variable catalogue and LAMOST DR5 remain unverified. These optional cone searches return catalogue metadata only. No pixel-level localization, spectra or ZTF time series were validated.
4. **Review.** PGlite exercised the repeatable Supabase migration, owner/editor/viewer/outsider access, and mutual visibility after submitting. Only the latest decision per reviewer contributes to agreement. Decisions remain in the history. Review queue votes are separate from shared project disposition notes, which are visible to members. A reviewer can revise their decision after discussion. Shared assignments need a project save. Reload the queue to see newly submitted reviews. Team submissions require a saved dataset and revision. Hosted Supabase was not configured or tested. Apply supabase/collaboration.sql to the intended instance before hosted use.
5. **Agent.** Local suggestions consider baseline, period, quality and available spatial evidence. Browser-tested the suggested action and period comparison in a 557px viewport. Hosted AI tests use mocked provider calls. No live AI key was used.
6. **Model evidence.** Browser lookup verified run 18f78401e341 and exact handoff of Gaia DR3 158252399348280704 to archive search. The file has 6,019 unique IDs. Training rows are filtered out. The four tabular votes and separate CNN support are displayed alongside the saved evolutionary estimate. Review suggestions use disagreement or insufficient evidence, fewest abstentions first. This is a deterministic shortlist. No new inference, active retraining, automatic model promotion or confirmation occurs. The inspected ensemble-apply-3 and ensemble-train-3 directories contain research results without an identified deployable model bundle. A validated inference package with matching preprocessing, model versions, thresholds and evaluation gates is required for scoring new uploads.

## Repeat verification

```sh
npm test
npm run build
STARTYPE_RUN="$HOME/Desktop/PREMISE/results/ensemble-apply-3" .venv/bin/python -m unittest server.test_archive
```

The final local run passed 28 JavaScript tests and 4 Python tests. The production build succeeded. The in-app browser covered the narrow analysis layout, review queue, Agent, and saved prediction lookup. No hosted multi-user session or deployment was performed.

GitHub Pages hosts only the frontend. An HTTPS API URL can be supplied through VITE_ARCHIVE_URL at build time. The local research API is intended for loopback use. Configure authentication, authorization, allowed origins and request limits before enabling any hosted access to private runs. The web build contains no bundled PREMISE prediction files.
