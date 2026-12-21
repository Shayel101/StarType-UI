export const GAIA_PROJECT_ID = 'catalog-gaia-dr3';

// These are a demonstration of reported aggregate figures, not rows bundled
// with the website. The three counts do not share one selection denominator.
export const GAIA_CATALOGUE = Object.freeze({
  sampleRows: 1291929,
  pmsCandidates: 21375,
  ebPmsCandidates: 127,
});

export function catalogueContextBanner() {
  return `<p class="catalog-context"><strong>Gaia DR3 catalog demo</strong> · 1,291,929 membership rows · 21,375 development-set PMS assignments · 127 separately selected EB–PMS candidates. These totals are context for the project, not measurements of the selected light curve.</p>`;
}

export function catalogueAnalysisView(importHref, resultsHref) {
  return `<section class="catalog-story" aria-label="Gaia DR3 demonstration scope">
    <div class="catalog-story-head"><div><div class="eyebrow">CATALOG-LEVEL DEMONSTRATION</div><h2>From membership rows to candidates for review.</h2><p>This project presents supplied aggregate figures. The full Gaia DR3 catalogue is not bundled with this website, and no 1.29-million-row analysis runs in the browser.</p></div><a class="button" href="${importHref}">Import a light curve</a></div>
    <div class="catalog-steps" aria-label="Candidate selection stages">
      <article><span>01 · SOURCE CATALOGUE</span><strong>1,291,929</strong><h3>Membership rows</h3><p>Full HR23 Gaia DR3 open-cluster member table. Rows are not necessarily unique stars.</p></article>
      <article><span>02 · DEVELOPMENT CENSUS</span><strong>21,375</strong><h3>PMS assignments</h3><p>A reported development-set PMS count. Its selection scope differs from the full catalogue.</p></article>
      <article><span>03 · FOLLOW-UP POOL</span><strong>127</strong><h3>EB–PMS candidates</h3><p>User-supplied candidate count for demonstration. Candidates require independent review; this is not a confirmed-star count.</p></article>
    </div>
    <p class="catalog-scope">These figures represent different selection stages. Do not divide one by another to infer prevalence or model precision.</p>
    <a class="text-link" href="${resultsHref}">Review the evidence and evaluation →</a>
  </section>`;
}

export function catalogueResultsView(analysisHref) {
  return `<section class="catalog-story catalog-results" aria-label="Gaia DR3 result interpretation">
    <div class="eyebrow">INTERPRET THE COUNTS</div><h2>Candidate counts are a starting point.</h2>
    <p>The 21,375 PMS figure refers to a development-set census, while 127 is a separate user-supplied EB–PMS candidate pool. Neither figure is a verified classification for every catalogue row.</p>
    <div class="catalog-evidence-grid">
      <article><h3>Population</h3><p>1,291,929 HR23 membership rows in the full Gaia DR3 open-cluster source table.</p></article>
      <article><h3>Classification scope</h3><p>21,375 PMS assignments from a development subset; 127 EB–PMS candidates from a separate selection stage.</p></article>
      <article><h3>Evaluation needed</h3><p>Inspect source IDs, membership, youth evidence, eclipse morphology, calibration and reviewer decisions before reporting confirmed systems.</p></article>
    </div>
    <p class="catalog-scope">This demo contains summary figures only. No per-star records, light curves, probabilities or classifier outputs are attached.</p>
    <a class="button" href="${analysisHref}">Back to catalog overview</a>
  </section>`;
}
