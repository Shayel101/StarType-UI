import Plotly from "plotly.js-basic-dist-min";
import { fold, binPhase, median } from "./science.js";
export function colors() {
  const s = getComputedStyle(document.documentElement);
  return {
    text: s.getPropertyValue("--text").trim(),
    muted: s.getPropertyValue("--muted").trim(),
    grid: s.getPropertyValue("--grid").trim(),
    accent: s.getPropertyValue("--mint").trim(),
    purple: s.getPropertyValue("--purple").trim(),
  };
}
const config = {
  responsive: true,
  displaylogo: false,
  scrollZoom: false,
  modeBarButtonsToRemove: ["lasso2d", "select2d"],
  toImageButtonOptions: {
    format: "png",
    scale: 2,
    filename: "startype-evidence",
  },
};
export function plot(id, traces, x, y, extra = {}) {
  const node = document.getElementById(id);
  if (!node) return;
  const c = colors();
  return Plotly.react(
    node,
    traces,
    {
      paper_bgcolor: "transparent",
      plot_bgcolor: "transparent",
      font: { family: "Inter, Arial, sans-serif", color: c.text, size: 12 },
      margin: { l: 60, r: 22, t: 22, b: 55 },
      hovermode: "closest",
      xaxis: {
        title: { text: x, font: { size: 13 } },
        gridcolor: c.grid,
        zeroline: false,
        tickfont: { color: c.muted },
      },
      yaxis: {
        title: { text: y, font: { size: 13 } },
        gridcolor: c.grid,
        zeroline: false,
        tickfont: { color: c.muted },
      },
      showlegend: false,
      ...extra,
    },
    config,
  );
}
export function renderAnalysis(data, settings, search) {
  const panel=document.getElementById('comparison')
  if(panel?.open)panel.onchange()
  const c = colors();
  let points = settings.quality
    ? data.points.filter((p) => p.quality === 0)
    : data.points;
  const norm = median(points.map((p) => p.flux));
  const scale = settings.normalize && norm !== 0 ? norm : 1;
  points = points.map((p) => ({
    ...p,
    flux: p.flux / scale,
    error: p.error / Math.abs(scale),
  }));
  const phased = fold(points, settings.period, settings.epoch),
    binned = binPhase(phased);
  const trace = {
    type: "scatter",
    mode: "markers",
    marker: { color: c.accent, size: 3.5, opacity: 0.7 },
  };
  plot(
    "phase-plot",
    [
      {
        ...trace,
        x: phased.map((p) => p.phase),
        y: phased.map((p) => p.flux),
        name: "Measurements",
        hovertemplate: "Phase %{x:.4f}<br>Flux %{y:.5f}<extra></extra>",
      },
      ...(settings.bins
        ? [
            {
              x: binned.map((p) => p.phase),
              y: binned.map((p) => p.flux),
              type: "scatter",
              mode: "lines+markers",
              line: { color: c.purple, width: 2 },
              marker: { size: 5 },
              name: "Median bins",
            },
          ]
        : []),
    ],
    "Phase (trial period)",
    settings.normalize ? "Relative flux" : "Flux (input units)",
  );
  plot(
    "time-plot",
    [{ ...trace, x: points.map((p) => p.time), y: points.map((p) => p.flux) }],
    "Time (input days)",
    settings.normalize ? "Relative flux" : "Flux (input units)",
  );
  if (search)
    plot(
      "period-plot",
      [
        {
          x: search.values.map((p) => p.period),
          y: search.values.map((p) => p.power),
          type: "scatter",
          mode: "lines",
          line: { color: c.purple, width: 2 },
        },
      ],
      "Trial period (days)",
      "Normalized LS power",
      {
        shapes: [
          {
            type: "line",
            x0: settings.period,
            x1: settings.period,
            y0: 0,
            y1: 1,
            yref: "paper",
            line: { color: c.accent, width: 1, dash: "dot" },
          },
        ],
      },
    );
  const bins = binPhase(phased, 60);
  const nearest = (p) =>
    bins.reduce((a, b) =>
      Math.abs(a.phase - p.phase) < Math.abs(b.phase - p.phase) ? a : b,
    );
  plot(
    "residual-plot",
    [
      {
        ...trace,
        x: phased.map((p) => p.phase),
        y: phased.map((p) => p.flux - nearest(p).flux),
      },
    ],
    "Phase (trial period)",
    "Flux − nearest phase-bin median",
  );
  return points;
}
export function overviewPlots() {
  const c = colors();
  plot(
    "validation-plot",
    [
      {
        type: "bar",
        x: ["Variability V", "Morphology M", "Evolution E"],
        y: [0.851, 0.893, 0.984],
        marker: { color: [c.accent, c.purple, c.accent] },
        text: ["0.851", "0.893", "0.984"],
        textposition: "auto",
      },
    ],
    "Classifier",
    "Balanced accuracy",
    {
      yaxis: {
        range: [0, 1.08],
        gridcolor: c.grid,
        title: "Balanced accuracy",
      },
      margin: { l: 60, r: 20, t: 20, b: 50 },
    },
  );
}
export function purgePlots() {
  document.querySelectorAll(".plot").forEach((p) => Plotly.purge(p));
}
