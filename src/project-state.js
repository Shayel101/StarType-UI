import { cleanRows } from "./dataset-validation.js";
export function validateSnapshot(value) {
  if (
    value?.schema !== "startype-project/1" ||
    !Array.isArray(value.datasets) ||
    value.datasets.length > 25 ||
    !value.reviews ||
    typeof value.reviews !== "object"
  )
    throw new Error("Invalid shared project document.");
  let catalogSummary;
  if (value.catalogSummary !== undefined) {
    const input = value.catalogSummary;
    const keys = ["sampleRows", "pmsCandidates", "ebPmsCandidates"];
    if (!input || typeof input !== "object" || keys.some((key) => !Number.isSafeInteger(input[key]) || input[key] < 0))
      throw new Error("Invalid catalog summary counts.");
    catalogSummary = Object.fromEntries(keys.map((key) => [key, input[key]]));
  }
  const ids = new Set();
  const trashInput = Array.isArray(value.trash) ? value.trash : [];
  if(value.datasets.length + trashInput.length > 25) throw new Error("Project limit: 25 datasets including trash.");
  const all = [...value.datasets, ...trashInput.map(t=>t.dataset)];
  const validated = all.map((d) => {
    if (
      !d ||
      typeof d.id !== "string" ||
      !/^[a-zA-Z0-9-]{1,80}$/.test(d.id) ||
      ids.has(d.id)
    )
      throw new Error("Invalid or duplicate dataset identifier.");
    ids.add(d.id);
    const data = cleanRows(
      d.points,
      String(d.name || "Shared target").slice(0, 200),
    );
    return {
      ...data,
      ...(d.spatial?.target&&Array.isArray(d.spatial.neighbors)&&JSON.stringify(d.spatial).length<30000?{spatial:d.spatial}:{}),
      ...(d.assignment?{assignment:{who:String(d.assignment.who||'').slice(0,80),due:String(d.assignment.due||'').slice(0,10)}}:{}),
      ...(Array.isArray(d.decisions)?{decisions:d.decisions.map(e=>({reviewer:'Me',revision:Number(e?.revision)||0,verdict:String(e?.verdict||'').slice(0,24),reason:String(e?.reason||'').slice(0,2000),evidence:String(e?.evidence||'').slice(0,120),created_at:String(e?.created_at||'').slice(0,40)}))}:{}),
      identity:String(d.identity||'').slice(0,120),
      hasFlags:d.hasFlags===true||data.points.some(p=>p.quality!==0),
      created:
        typeof d.created === "string" ? d.created : "1970-01-01T00:00:00.000Z",
      id: d.id,
      source: String(d.source || d.name || "Shared target").slice(0, 300),
      demo: d.demo === true,
      demoType: ["PMS", "EB", "EB-PMS"].includes(d.demoType)
        ? d.demoType
        : "EB",
      period: Number.isFinite(d.period) && d.period > 0 ? d.period : 1,
      epoch: Number.isFinite(d.epoch) ? d.epoch : data.epoch,
    };
  });
  const datasets=validated.slice(0,value.datasets.length);
  const trash=trashInput.map((t,i)=>({dataset:validated[value.datasets.length+i],deletedAt:typeof t.deletedAt === "string"?t.deletedAt:null,review:{status:["Pending","Keep","Reject","Defer"].includes(t.review?.status)?t.review.status:"Pending",text:String(t.review?.text||"").slice(0,5000),updated:t.review?.updated||null}}));
  const reviews = Object.fromEntries(
    datasets.map((d) => {
      const r = value.reviews[d.id] || {};
      return [
        d.id,
        {
          status: ["Pending", "Keep", "Reject", "Defer"].includes(r.status)
            ? r.status
            : "Pending",
          text: String(r.text || "").slice(0, 5000),
          updated: typeof r.updated === "string" ? r.updated : null,
        },
      ];
    }),
  );
  return { schema: "startype-project/1", datasets, reviews, trash, ...(catalogSummary ? { catalogSummary } : {}) };
}
export function encodeSnapshot(datasets, reviews, trash=[], catalogSummary=null) {
  const snapshot = validateSnapshot({
    schema: "startype-project/1",
    datasets,
    reviews,
    trash,
    ...(catalogSummary ? { catalogSummary } : {}),
  });
  if (
    new TextEncoder().encode(JSON.stringify(snapshot)).length >
    4 * 1024 * 1024
  )
    throw new Error(
      "This project exceeds 4 MB. Use fewer measurements or split it into projects.",
    );
  return snapshot;
}
