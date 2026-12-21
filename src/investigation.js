import { summarize, demoEvidence } from "./science.js";
export function findTargets(data, q) {
  const compact = (s) =>
    String(s)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  return data.filter((d) =>
    [d.name, d.source, d.id, d.identity].some(
      (v) => v && compact(v).includes(compact(q)),
    ),
  );
}
export function facts(d) {
  const s = summarize(d.points),
    example = d.demo ? demoEvidence(d) : null;
  return [
    [
      "Stellar youth",
      example ? example.youth + " · example" : "Independent evidence needed",
      "",
    ],
    [
      "Eclipses",
      d.demo && d.demoType !== "PMS"
        ? "Simulated dips"
        : "Inspect folded curve",
      "phase-plot",
    ],
    [
      "Quality flags",
      d.hasFlags ? s.flagged + " of " + s.count : "Unavailable",
      "time-plot",
    ],
    [
      "Contamination",
      d.spatial?.neighbors.length
        ? d.spatial.neighbors.length - 1 + " other Gaia sources in field"
        : "No spatial check yet",
      "",
    ],
    ["Period", "Inspect possible aliases", "period-plot"],
  ];
}
export function card(d, esc, href) {
  return `<article class="chart-panel investigation"><div class="eyebrow">OBSERVATIONAL EVIDENCE</div><h2>Evidence card</h2><p>${esc(d.identity || d.name)}</p>${facts(
    d,
  )
    .map(
      ([k, v, id]) =>
        `<div class="fact"><strong>${k}</strong>${id ? `<button class="text-button" data-focus="${id}">${esc(v)} ↗</button>` : esc(v)}</div>`,
    )
    .join(
      "",
    )}${d.spatial?.neighbors?.length ? `<details id="field-view"><summary>Inspect Gaia field</summary><div class="tools"><select aria-label="Gaia plot"><option value="sky">Nearby sources</option><option value="colour">Colour–magnitude diagram</option></select></div><div class="plot" id="field-plot"></div><output class="fineprint"></output><form id="survey-context" class="tools"><select aria-label="Catalogue"><option>SIMBAD</option><option>2MASS</option><option>AllWISE</option><option>ZTF</option><option>LAMOST</option></select><button class="button small">Search within 5″</button></form><div id="context-records" role="status"></div><p>Search offsets</p>${d.spatial.neighbors.map((r) => `<div class="fact">${esc(r?.id)} · G ${esc(r?.g ?? "—")} · ${esc(r?.sep)}″</div>`).join("")}</details>` : ""}<div class="tools"><a class="button small" href="${href}">Evaluate</a><button class="text-button" id="save-card">Export evidence</button></div></article>`;
}
