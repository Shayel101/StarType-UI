export const median = (values) => {
  const a = values.filter(Number.isFinite).sort((a, b) => a - b);
  const m = Math.floor(a.length / 2);
  return a.length ? (a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2) : NaN;
};
export function summarize(points) {
  if (!points.length) return { count: 0 };
  const flux = points.map((p) => p.flux),
    center = median(flux);
  return {
    count: points.length,
    start: points[0].time,
    end: points.at(-1).time,
    baseline: points.at(-1).time - points[0].time,
    median: center,
    scatter: 1.4826 * median(flux.map((f) => Math.abs(f - center))),
    min: Math.min(...flux),
    max: Math.max(...flux),
    flagged: points.filter((p) => p.quality !== 0).length,
  };
}
export function phase(time, period, epoch) {
  return ((time - epoch) / period + 0.25) % 1 < 0
    ? (((time - epoch) / period + 0.25) % 1) + 1 - 0.25
    : (((time - epoch) / period + 0.25) % 1) - 0.25;
}
export function fold(points, period, epoch) {
  if (!(period > 0) || !Number.isFinite(epoch))
    throw new Error("Enter a positive period and a finite epoch.");
  return points
    .map((p) => ({ ...p, phase: phase(p.time, period, epoch) }))
    .sort((a, b) => a.phase - b.phase);
}
export function binPhase(points, bins = 60) {
  const buckets = Array.from({ length: bins }, () => []);
  points.forEach((p) =>
    buckets[
      Math.min(bins - 1, Math.max(0, Math.floor((p.phase + 0.25) * bins)))
    ].push(p.flux),
  );
  return buckets
    .map((v, i) => ({
      phase: (i + 0.5) / bins - 0.25,
      flux: median(v),
      count: v.length,
    }))
    .filter((b) => b.count);
}
export function demoData(kind = "EB") {
  let seed = 18;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const period = kind === "PMS" ? 3.72 : kind === "EB-PMS" ? 3.184 : 2.0542,
    epoch = 1685;
  const points = Array.from({ length: 1800 }, (_, i) => {
    const time = 1684 + i * 0.0147;
    const p = phase(time, period, epoch);
    const dist = Math.min(Math.abs(p), Math.abs(p - 1));
    return {
      time,
      flux:
        kind === "PMS"
          ? 1 +
            0.045 * Math.sin((2 * Math.PI * (time - epoch)) / period) +
            0.012 * Math.sin(time * 2.1) +
            (random() - 0.5) * 0.008
          : 1 +
            (kind === "EB-PMS"
              ? 0.012 * Math.sin((2 * Math.PI * (time - epoch)) / 4.7)
              : 0) -
            0.267 * Math.exp(-0.5 * (dist / 0.018) ** 2) -
            0.108 * Math.exp(-0.5 * ((p - 0.5) / 0.024) ** 2) +
            (random() - 0.5) * 0.008,
      error: 0.0023,
      quality: i % 137 === 0 ? 1 : 0,
    };
  });
  return {
    id: "demo-" + kind.toLowerCase(),
    name: kind + " · demonstration",
    demoType: kind,
    source: "Synthetic teaching dataset",
    demo: true,
    hasFlags: true,
    period,
    epoch,
    points,
    created: new Date().toISOString(),
  };
}
export const demoCollection = () => [
  demoData("PMS"),
  demoData("EB"),
  demoData("EB-PMS"),
];
export function demoEvidence(data) {
  if (!data.demo) return null;
  const type = data.demoType || "EB";
  return {
    type,
    title:
      type === "PMS"
        ? "Pre-main-sequence candidate"
        : type === "EB-PMS"
          ? "Young eclipsing-binary candidate"
          : "Eclipsing-binary candidate",
    variability: type === "PMS" ? "Rotational variability" : "Eclipsing binary",
    morphology:
      type === "PMS" ? "Not applicable" : type === "EB-PMS" ? "0.88" : "0.84",
    youth: type === "EB" ? "Not assessed" : type === "PMS" ? "0.93" : "0.91",
    description:
      type === "PMS"
        ? "A synthetic rotating-star light curve. The example youth score represents independent stellar evidence; variability alone does not establish youth."
        : type === "EB"
          ? "A synthetic eclipsing-binary light curve with unequal minima. Eclipses alone do not establish pre-main-sequence status."
          : "Synthetic eclipses with additional variability. The example combines eclipse morphology and independent evidence of youth.",
  };
}
// Normalized classical Lomb–Scargle with a fixed sample mean and phase shift.
// It is a period-search diagnostic. Peak power is not a class probability.
export function periodogram(points, minPeriod, maxPeriod, steps = 650) {
  if (!(minPeriod > 0 && maxPeriod > minPeriod) || points.length < 10)
    throw new Error(
      "Period search needs at least 10 points and an increasing positive period range.",
    );
  const stride = Math.max(1, Math.ceil(points.length / 2500));
  const sample = points.filter((_, i) => i % stride === 0);
  const mean = sample.reduce((s, p) => s + p.flux, 0) / sample.length;
  const variance =
    sample.reduce((s, p) => s + (p.flux - mean) ** 2, 0) / sample.length;
  const t0 = sample[0].time,
    result = [];
  for (let k = 0; k < steps; k++) {
    const f =
        1 / maxPeriod + (k / (steps - 1)) * (1 / minPeriod - 1 / maxPeriod),
      w = 2 * Math.PI * f;
    let ss = 0,
      cc = 0;
    for (const p of sample) {
      ss += Math.sin(2 * w * (p.time - t0));
      cc += Math.cos(2 * w * (p.time - t0));
    }
    const tau = Math.atan2(ss, cc) / (2 * w);
    let yc = 0,
      ys = 0,
      c2 = 0,
      s2 = 0;
    for (const p of sample) {
      const c = Math.cos(w * (p.time - t0 - tau)),
        s = Math.sin(w * (p.time - t0 - tau));
      yc += (p.flux - mean) * c;
      ys += (p.flux - mean) * s;
      c2 += c * c;
      s2 += s * s;
    }
    const power =
      variance > 0 && c2 > 0 && s2 > 0
        ? ((yc * yc) / c2 + (ys * ys) / s2) / (sample.length * variance)
        : 0;
    result.push({ period: 1 / f, power });
  }
  return {
    values: result.sort((a, b) => a.period - b.period),
    peak: result.reduce((a, b) => (a.power > b.power ? a : b)),
    used: sample.length,
  };
}
