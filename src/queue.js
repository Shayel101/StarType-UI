export function consensus(entries) {
  const latest = new Map();
  for (const e of entries)
    if (!latest.has(e.reviewer)) latest.set(e.reviewer, e.verdict);
  return latest.size < 2
    ? latest.size
      ? "Reviewed"
      : "Pending"
    : new Set(latest.values()).size > 1
      ? "Disagreement"
      : "Agreement";
}
export async function queue({
  root,
  data,
  collab,
  client,
  save,
  open,
  esc,
  download,
  revision,
}) {
  const team = collab.active,
    project = collab.info?.id;
  if (!data.length) {
    root.textContent = "Import a light curve to start reviewing.";
    return;
  }
  let records = [],
    members = [];
  if (team) {
    const [reviews, people] = await Promise.all([
      client.rpc("startype_review_list", { p_id: project }),
      client
        .from("startype_members")
        .select("user_id,display_name,role")
        .eq("project_id", project),
    ]);
    if (!root.isConnected) return;
    if (reviews.error || people.error) {
      root.textContent =
        "Reviews unavailable. Check connection and review database migration.";
      return;
    }
    records = reviews.data;
    members = people.data.filter((m) => m.role !== "viewer");
  }
  const name = (id) =>
    members.find((m) => m.user_id === id)?.display_name || id;
  function paint() {
    root.innerHTML = data
      .map((d, i) => {
        const entries = team
          ? records.filter((r) => r.dataset === d.id)
          : d.decisions || [];
        return `<article class="chart-panel investigation"><div class="fact"><button class="text-button" data-open="${i}">${esc(d.name)} ↗</button><span class="badge">${consensus(entries)}</span></div>
 <form class="tools" data-assign="${i}"><label>Reviewer <select name="who"><option value="">Unassigned</option>${(team ? members : [{ user_id: "Me", display_name: "Me" }]).map((m) => `<option value="${esc(m.user_id)}" ${d.assignment?.who === m.user_id ? "selected" : ""}>${esc(m.display_name)}</option>`).join("")}</select></label><label>Due <input type="date" name="due" value="${esc(d.assignment?.due)}"></label>${collab.readOnly ? "" : '<button class="button small">Assign</button>'}</form>
 ${collab.readOnly ? "" : `<details><summary>Record assessment</summary><form class="tools" data-vote="${i}"><select name="verdict" aria-label="Candidate type"><option>PMS</option><option>EB</option><option>EB-PMS</option><option>Other</option><option selected>Uncertain</option></select><select name="evidence" aria-label="Evidence"><option>Phase curve</option><option>Photometry</option><option>Periodogram</option><option>Gaia field</option><option>Youth evidence</option><option>Resolution</option></select><textarea required maxlength="2000" name="reason" placeholder="Measurement and rationale" aria-label="Reason"></textarea><button class="button primary small">Submit review</button></form></details>`}
 ${entries.map((e) => `<div class="fact"><strong>${esc(name(e.reviewer))} · ${esc(e.verdict)}</strong><span>${esc(e.evidence)} · Revision ${esc(e.revision)} · ${esc(new Date(e.created_at).toLocaleString())}</span><p>${esc(e.reason)}</p></div>`).join("")}
 ${entries.length ? `<button class="text-button" data-export="${i}">Export reviews</button>` : ""}</article>`;
      })
      .join("");
    if (collab.readOnly)
      root
        .querySelectorAll("input,select")
        .forEach((el) => (el.disabled = true));
    root
      .querySelectorAll("[data-open]")
      .forEach((b) => (b.onclick = () => open(data[b.dataset.open].id)));
    root.querySelectorAll("[data-export]").forEach(
      (b) =>
        (b.onclick = () => {
          const d = data[b.dataset.export];
          download(
            "reviews.json",
            JSON.stringify(
              {
                id: d.id,
                source: d.source,
                identity: d.identity,
                entries: team
                  ? records.filter((r) => r.dataset === d.id)
                  : d.decisions,
              },
              null,
              2,
            ),
          );
        }),
    );
    root.querySelectorAll("form").forEach(
      (f) =>
        (f.onsubmit = async (e) => {
          e.preventDefault();
          if (!root.isConnected || collab.readOnly) return;
          const d = data[f.dataset.assign ?? f.dataset.vote],
            values = Object.fromEntries(new FormData(f)),
            button = f.querySelector("button");
          button.disabled = true;
          try {
            if (f.dataset.assign != null) {
              d.assignment = values;
              await save("Assigned review");
              button.textContent = team ? "Save to sync" : "Assigned";
              button.disabled = false;
              return;
            } else {
              if (!values.reason.trim()) throw Error("Enter a reason.");
              values.evidence += " · P = " + d.period + " d";
              if (team) {
                if (collab.dirty)
                  throw Error("Save the shared revision before submitting.");
                const { error } = await client.rpc("startype_review", {
                  p_id: project,
                  p_dataset: d.id,
                  p_verdict: values.verdict,
                  p_reason: values.reason,
                  p_evidence: values.evidence,
                  p_revision: collab.info.revision,
                });
                if (error) throw error;
                if (root.isConnected)
                  await queue({
                    root,
                    data,
                    collab,
                    client,
                    save,
                    open,
                    esc,
                    download,
                    revision,
                  });
                return;
              }
              d.decisions = [
                {
                  ...values,
                  revision: revision(),
                  created_at: new Date().toISOString(),
                  reviewer: "Me",
                },
                ...(d.decisions || []),
              ];
              await save("Recorded assessment");
            }
            paint();
          } catch (error) {
            button.disabled = false;
            let p =
              f.querySelector("output") || document.createElement("output");
            p.textContent = error.message;
            f.append(p);
          }
        }),
    );
  }
  paint();
}
