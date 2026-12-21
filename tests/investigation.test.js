import { profiles } from "../src/compare.js";
import { consensus } from "../src/queue.js";
import { guidance } from "../src/guidance.js";
import { fieldSeries } from "../src/field.js";
import { cleanRows } from "../src/dataset-validation.js";
import { encodeSnapshot } from "../src/project-state.js";
import test from "node:test";
import assert from "node:assert/strict";
import { findTargets, facts } from "../src/investigation.js";
test("only the latest vote per person counts", () => {
  const entries = [
    { reviewer: "A", verdict: "EB" },
    { reviewer: "B", verdict: "PMS" },
  ];
  assert.equal(consensus(entries), "Disagreement");
  assert.equal(
    consensus([{ reviewer: "A", verdict: "PMS" }, ...entries]),
    "Agreement",
  );
});
test("guidance distinguishes missing and flagged data", () => {
  const d = {
    points: [
      { time: 0, quality: 1 },
      { time: 2, quality: 0 },
    ],
  };
  assert.match(guidance(d, 2), /fewer than two/);
  assert.match(guidance(d, 2), /unavailable/);
  assert.match(guidance({ ...d, hasFlags: true }, 1), /filtered/);
});
test("sky offsets cross RA zero and missing colours stay missing", () => {
  const target = { id: "1", ra: 359.999, dec: 0, g: 10, color: null };
  const spatial = {
    target,
    neighbors: [target, { id: "2", ra: 0.001, dec: 0, color: 1, g: 12 }],
  };
  assert.ok(Math.abs(fieldSeries(spatial, "sky")[0].x[0] - 7.2) < 1e-5);
  assert.deepEqual(fieldSeries(spatial, "colour")[1].x, []);
});
test("preserves assignment, source, and independent assessments; rejects mixed-source files", () => {
  const rows = Array.from({ length: 10 }, (_, time) => ({
    time,
    flux: 1,
    source_id: "1234567890123456789",
  }));
  const d = cleanRows(rows, "curve");
  d.assignment = { who: "Me", due: "2027-01-01" };
  d.decisions = [
    {
      reviewer: "Me",
      verdict: "Uncertain",
      reason: "Check pixels",
      evidence: "Phase",
      revision: 1,
      created_at: new Date().toISOString(),
    },
  ];
  const saved = encodeSnapshot([d], {}).datasets[0];
  assert.deepEqual(saved.decisions, d.decisions);
  assert.equal(saved.identity, "Source 1234567890123456789");
  assert.equal(saved.hasFlags, false);
  assert.deepEqual(saved.assignment, d.assignment);
  rows[2].source_id = "1234567890123456788";
  assert.throws(() => cleanRows(rows, "mixed"), /one source/);
});
test("negative cycles, quality cuts and aliases", () => {
  const d = {
    points: Array.from({ length: 21 }, (_, i) => ({
      time: i - 10,
      flux: 1,
      quality: +(i === 0),
    })),
  };
  const s = { period: 1, epoch: 0, quality: true };
  assert.deepEqual(
    profiles(d, s, "cycles").map((l) => l.count),
    [10, 10],
  );
  assert.deepEqual(
    profiles(d, s, "period").map((l) => parseFloat(l.name)),
    [0.5, 1, 2],
  );
  assert.deepEqual(
    profiles(d, s, "quality").map((l) => l.count),
    [21, 20],
  );
});
test("source search retains low digits and missing flags remain unknown", () => {
  const a = {
    identity: "Gaia DR3 1234567890123456789",
    points: [{ time: 0, flux: 1, quality: 0 }],
  };
  assert.equal(findTargets([a], "1234567890123456788").length, 0);
  assert.equal(findTargets([a], "gaia dr3 1234567890123456789")[0], a);
  assert.equal(facts(a)[2][1], "Unavailable");
});
