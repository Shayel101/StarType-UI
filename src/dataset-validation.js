export const aliases = {
  time: ["time", "bjd", "btjd", "jd", "mjd", "date"],
  flux: ["flux", "pdcsap_flux", "sap_flux", "relative_flux", "normalized_flux"],
  error: ["flux_err", "pdcsap_flux_err", "sap_flux_err", "error"],
  quality: ["quality", "sap_quality", "flag"],
};
export function cleanRows(rows, name) {
  if (!Array.isArray(rows) || rows.length > 100000)
    throw new Error("Use an array of at most 100,000 records.");
  rows = rows.map((r) =>
    Object.fromEntries(Object.entries(r).map(([k, v]) => [k.toLowerCase(), v])),
  );
  const keys = Object.keys(rows[0] || {}),
    columns = Object.fromEntries(
      Object.entries(aliases).map(([kind, names]) => [
        kind,
        names.find((n) => keys.includes(n)),
      ]),
    );
  if (!columns.time || !columns.flux)
    throw new Error(
      "Required columns: time and flux. Supported aliases include BTJD and PDCSAP_FLUX.",
    );
  const number = (v) =>
    v === null || v === undefined || String(v).trim() === "" ? NaN : Number(v);
  const identifiers=new Set(rows.map(r=>r.source_id??r.tic_id).filter(v=>v!=null&&v!==''))
  if(identifiers.size>1||[...identifiers].some(v=>typeof v==='number'&&!Number.isSafeInteger(v)))throw Error('Use one source per light curve and quote long IDs as strings.')
  const points = rows
    .map((r) => ({
      time: number(r[columns.time]),
      flux: number(r[columns.flux]),
      error: number(r[columns.error]),
      quality: columns.quality
        ? Number.isSafeInteger(number(r[columns.quality]))
          ? number(r[columns.quality])
          : -1
        : 0,
    }))
    .filter((p) => Number.isFinite(p.time) && Number.isFinite(p.flux))
    .sort((a, b) => a.time - b.time);
  if (points.length < 10)
    throw new Error("At least 10 valid time and flux pairs are required.");
  if (points.length > 50000)
    throw new Error("Limit each light curve to 50,000 valid points.");
  if (points.at(-1).time === points[0].time)
    throw new Error("Time values must span more than one instant.");
  return {
    id: crypto.randomUUID(),
    name,
    source: name,
    demo: false,
    points,
    period: 1,
    epoch: points[0].time,
    discarded: rows.length - points.length,
    hasFlags:!!columns.quality,
    identity: identifiers.size?(keys.includes('source_id')?'Source ':'TIC ')+[...identifiers][0]:'',
    columns,
    created: new Date().toISOString(),
  };
}
