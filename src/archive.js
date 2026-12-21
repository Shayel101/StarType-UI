import { fitsRows, cleanRows } from "./files.js";
const base =
  import.meta.env.VITE_ARCHIVE_URL ||
  (["localhost", "127.0.0.1"].includes(location.hostname)
    ? "http://127.0.0.1:8000"
    : "");
export const archiveView = `<details class="chart-panel investigation" id="archives"><summary>Find a star in the archives</summary><form class="tools"><input required maxlength="90" aria-label="Archive query" placeholder="Gaia DR3 ID, TIC ID, name or RA, Dec in degrees"><button class="button small">Search</button></form><small>Prefix IDs with Gaia DR3 or TIC. Use Local followed by an ID for a configured Parquet catalogue. Queries are sent to the archive service.</small><p role="status"></p><div id="neighbors"></div><div id="sectors"></div></details>`;
export async function get(path, params) {
  if (!base) throw Error("Archive service is not configured on this host.");
  const r = await fetch(base + "/" + path + "?" + new URLSearchParams(params), {
    signal: AbortSignal.timeout(150000),
  });
  if (!r.ok) throw Error((await r.json()).detail || "Archive request failed");
  return path === "curve" ? r.arrayBuffer() : r.json();
}
export function bindContext(d, esc, download) {
  const form = document.querySelector("#survey-context");
  if (!form) return;
  const out = document.querySelector("#context-records");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const survey = form.querySelector("select").value,
      { ra, dec } = d.spatial.target;
    form.querySelector("button").disabled = true;
    out.textContent = "Checking " + survey + "…";
    try {
      const result = await get("context", { survey, ra, dec });
      out.innerHTML =
        "<p>" +
        esc(result.catalog) +
        " · " +
        result.matches.length +
        " possible matches within 5″. Coordinates are not corrected for proper motion.</p>" +
        result.matches
          .map(
            (row, i) =>
              "<details><summary>Match " +
              (i + 1) +
              "</summary>" +
              Object.entries(row)
                .map(
                  ([k, v]) =>
                    '<div class="fact"><strong>' +
                    esc(k) +
                    "</strong>" +
                    esc(v) +
                    "</div>",
                )
                .join("") +
              "</details>",
          )
          .join("");
      if (result.matches.length) {
        const button = document.createElement("button");
        button.className = "text-button";
        button.textContent = "Export matches";
        button.onclick = () =>
          download(
            survey + ".json",
            JSON.stringify(
              { target: d.identity, ra, dec, radiusArcsec: 5, ...result },
              null,
              2,
            ),
          );
        out.append(button);
      }
    } catch (e) {
      out.textContent = e.message;
    } finally {
      form.querySelector("button").disabled = false;
    }
  };
}
export function bindArchive(esc, add) {
  const panel = document.querySelector("#archives");
  if (!panel) return;
  const status = panel.querySelector("p"),
    list = panel.querySelector("#neighbors"),
    sectors = panel.querySelector("#sectors");
  let busy = false;
  async function run(work) {
    if (busy) return;
    busy = true;
    status.textContent = "Looking up observations…";
    try {
      await work();
      if (status.textContent === "Looking up observations…")
        status.textContent = "";
    } catch (e) {
      status.textContent =
        e instanceof TypeError
          ? "Archive service unavailable. Start the local service or check its URL."
          : e.message;
    } finally {
      busy = false;
    }
  }
  panel.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      list.replaceChildren();
      sectors.replaceChildren();
      const q = panel.querySelector("input").value.trim(),
        local = /^local +/i.test(q);
      const rows = local
        ? await get("catalog", { source_id: q.split(/ +/)[1] })
        : await get("lookup", { q });
      status.textContent = local
        ? "Local matches · " + rows.length
        : rows.length +
          " Gaia DR3 sources within 60″ (up to 50). Check offsets and brightness before associating a light curve.";
      list.innerHTML = rows
        .map(
          (r) =>
            `<div class="fact"><strong>${esc(r.id)}</strong><span>${esc(r.ra)}°, ${esc(r.dec)}° · ${local ? "Local" : esc(r.sep) + "″ · G " + esc(r.g ?? "—") + " · BP−RP " + esc(r.color ?? "—")}</span><button class="text-button">Find TESS sectors</button></div>`,
        )
        .join("");
      list.querySelectorAll("button").forEach(
        (b, i) =>
          (b.onclick = () =>
            run(async () => {
              sectors.replaceChildren();
              const r = rows[i],
                matches = await get("sectors", { ra: r.ra, dec: r.dec });
              sectors.innerHTML =
                "<h3>Gaia DR3 " +
                esc(r.id) +
                "</h3>" +
                (matches.length
                  ? matches
                      .map(
                        (m) =>
                          `<div class="fact">TIC ${esc(m.tic)} · Sector ${esc(m.sector)} · ${esc(m.separation)}″ <button class="button small">Import curve</button></div>`,
                      )
                      .join("")
                  : "No standard-cadence SPOC time series within 10″.");
              sectors.scrollIntoView({ block: "nearest" });
              sectors.querySelectorAll("button").forEach(
                (button, j) =>
                  (button.onclick = () =>
                    run(async () => {
                      const m = matches[j],
                        bytes = await get("curve", { obs: m.obs });
                      if (!panel.isConnected) return;
                      const d = cleanRows(
                        fitsRows(bytes),
                        "TIC " + m.tic + " · Sector " + m.sector,
                      );
                      d.identity = "Gaia DR3 " + r.id;
                      d.source =
                        "MAST SPOC " +
                        m.obs +
                        " · " +
                        d.identity +
                        " (proposed match, " +
                        m.separation +
                        "″) · BTJD";
                      d.spatial = {
                        target: r,
                        observation: m,
                        neighbors: local ? [] : rows,
                      };
                      await add(d);
                    })),
              );
            })),
      );
    });
  };
}
