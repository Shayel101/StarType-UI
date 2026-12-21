import { get } from "./archive.js";
export const researchView = `<details class="chart-panel investigation" id="research"><summary>PREMISE · Candidate records</summary><p class="fineprint">Saved research predictions. The PMS estimate comes from the evolutionary model. Light-curve votes describe variability. Training sources are excluded.</p><form class="tools"><input aria-label="PREMISE source ID" required pattern="[0-9]{1,19}" placeholder="Gaia DR3 source ID"><button class="button small">Find record</button><button type="button" class="text-button">Suggest review targets</button></form><div role="status"></div></details>`;
export function bindResearch(esc, download, d) {
  const panel = document.querySelector("#research");
  if (!panel) return;
  const input = panel.querySelector("input"),
    out = panel.querySelector("[role=status]"),
    archive = document.querySelector("#archives");
  const id = d?.identity?.match(/^(?:Source|Gaia DR3) (\d+)$/)?.[1];
  if (!archive && id) {
    input.value = id;
    input.readOnly = true;
    panel.querySelector("[type=button]").hidden = true;
    panel.querySelector("summary").textContent = "PREMISE · Check this source";
  }
  let serial = 0;
  async function run(source_id) {
    const token = ++serial;
    out.textContent = "Checking saved results…";
    try {
      const result = await get("research", { source_id });
      if (token !== serial) return;
      const { run, date, rows, models } = result;
      out.innerHTML =
        "<p>Run " +
        esc(run) +
        " · " +
        esc(date) +
        "</p>" +
        (source_id
          ? ""
          : "<p>Up to 20 unresolved cases, ordered by fewest abstentions. These are suggestions for review only.</p>") +
        (rows.length ? "" : "No eligible record found.");
      rows.forEach((r) => {
        const node = document.createElement("details");
        node.open = !!source_id;
        node.innerHTML = `<summary>Gaia DR3 ${esc(r.source_id)} · ${esc(r.star_id)} · ${esc(r.status.replaceAll("_", " "))}</summary><p>${id === r.source_id ? "Source ID matches. " : "Separate archive record. "}These scores refer to the saved run. P(PMS) = ${r.p_pms == null ? "unavailable" : r.p_pms.toFixed(3)} · ${esc(r.n_abstained)} tabular abstentions</p>${models.map((m) => `<div class="fact"><strong>${m === "cnn1d" ? "1D CNN · support" : esc(m.toUpperCase())}</strong>${r[m + "_abstain"] ? "Abstained · " + esc(r[m + "_reason"] || "reason unavailable") : esc(r[m + "_var"] || "Unavailable") + " · score " + (r[m + "_prob"]?.toFixed(3) ?? "—")}</div>`).join("")}<div class="tools"><button class="text-button">Export record</button>${archive ? '<button class="button small">Find observations</button>' : ""}</div>`;
        node.querySelector("button").onclick = () =>
          download(
            "premise-" + r.source_id + ".json",
            JSON.stringify({ run, date, record: r }, null, 2),
          );
        if (archive)
          node.querySelector(".button").onclick = () => {
            archive.open = true;
            archive.querySelector("input").value = "Gaia DR3 " + r.source_id;
            archive.querySelector("form").requestSubmit();
            archive.scrollIntoView({ block: "center" });
          };
        out.append(node);
      });
    } catch (e) {
      if (token === serial)
        out.textContent =
          e instanceof TypeError
            ? "Start the local research service to load records."
            : e.message;
    }
  }
  panel.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    run(input.value);
  };
  panel.querySelector("[type=button]").onclick = () => run("");
}
