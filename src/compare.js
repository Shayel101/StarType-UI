import { fold, binPhase, median } from "./science.js";
export function profiles(d, s, mode, other) {
  const { period, epoch, quality } = s,
    clean = (d) => d.points.filter((p) => !quality || !p.quality),
    rows = clean(d);
  const parity = (r) =>
    Math.abs(Math.floor((r.time - epoch) / period + 0.25) % 2);
  const groups =
    mode === "cycles"
      ? [
          ["Even", rows.filter((r) => !parity(r))],
          ["Odd", rows.filter(parity)],
        ]
      : mode === "quality"
        ? [
            ["All", d.points],
            ["Unflagged", d.points.filter((p) => !p.quality)],
          ]
        : mode === "pair"
          ? [
              ["Selected", rows],
              ["Comparison", clean(other)],
            ]
          : [0.5, 1, 2].map((f) => [
              (period * f).toPrecision(5) + " d",
              rows,
              period * f,
            ]);
  return groups.map(([name, points, p = period]) => {
    const norm = median(points.map((r) => r.flux));
    const bins =
      norm && points.length >= 5 ? binPhase(fold(points, p, epoch), 80) : [];
    return {
      name,
      x: bins.map((b) => b.phase),
      y: bins.map((b) => b.flux / norm),
      count: points.length,
    };
  });
}
export function comparison(d, others, esc) {
  return `<details class="chart-panel investigation" id="comparison"><summary>Compare light curves</summary><div class="tools"><select id="compare-mode" aria-label="Comparison"><option value="period">½P · P · 2P</option><option value="cycles">Odd and even cycles</option>${d.hasFlags ? '<option value="quality">Quality filtering</option>' : ""}${others.length ? '<option value="pair">Another sector or reduction</option>' : ""}</select><select hidden id="other" aria-label="Comparison dataset">${others.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join("")}</select></div><div id="compare-plot" class="plot"></div><p class="fineprint" id="compare-note"></p></details>`;
}
export function drawComparison(d, collection, settings, plot, colors) {
  const mode = document.getElementById("compare-mode").value,
    other = document.getElementById("other");
  other.hidden = mode !== "pair";
  const lines = profiles(
    d,
    settings,
    mode,
    collection.find((v) => v.id === other.value),
  );
  const c = colors();
  document.getElementById("compare-note").textContent = lines.some(
    (l) => !l.x.length,
  )
    ? "Insufficient measurements or zero median for one or more profiles."
    : mode === "pair"
      ? "Both series use the selected epoch and period. Verify the target and time system before interpreting offsets."
      : "Each series uses its own median. Empty phase bins are omitted. The saved trial period is unchanged.";
  plot(
    "compare-plot",
    lines.map(({ x, y, name }, i) => ({
      name,
      x,
      y,
      type: "scatter",
      mode: "markers",
      marker: {
        color: [c.accent, c.purple, c.text][i],
        size: 7,
        symbol: ["circle", "diamond-open", "cross"][i],
      },
    })),
    "Phase",
    "Relative flux",
    { showlegend: true, legend: { orientation: "h", y: 1.2 } },
  );
}
