import { validateSnapshot } from "./project-state.js";
const escape = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function createCollaboration(client, hooks) {
  let project = null,
    dirty = false,
    busy = false,
    channel = null,
    poll = null,
    user = null,
    version = 0,
    refreshing = false;
  let invite = "";
  try {
    invite = sessionStorage.getItem("startype-invite") || "";
  } catch {}
  const dialog = document.createElement("dialog");
  dialog.id = "collaboration-dialog";
  document.body.append(dialog);
  const bar = document.createElement("div");
  bar.className = "project-bar";
  bar.hidden = true;
  document.querySelector(".topbar").after(bar);
  const $ = (s) => dialog.querySelector(s);
  function notify(text) {
    hooks.toast(text);
  }
  async function rpc(name, args) {
    if (!client)
      throw new Error(
        "Connect Supabase and run the collaboration setup to enable shared projects.",
      );
    const { data, error } = await client.rpc(name, args);
    if (error) throw error;
    return data;
  }
  function renderBar(status) {
    bar.hidden = !project;
    if (!project) return;
    const writable = project.role !== "viewer";
    bar.innerHTML = `<div><strong>${escape(project.name)}</strong><span>${escape(status || (dirty ? "Unsaved changes" : "Saved revision " + project.revision))} · ${escape(project.role)}</span></div><div class="project-actions"><button class="button small" data-save ${!writable || busy || !dirty ? "disabled" : ""}>Save project</button><button class="text-button" data-latest>Load latest</button></div>`;
    bar.querySelector("[data-save]").onclick = save;
    bar.querySelector("[data-latest]").onclick = () =>
      load(project.id, true).catch((e) => notify(e.message));

  }
  function markDirty() {
    if (project && project.role !== "viewer") {
      dirty = true;
      renderBar();
    }
  }
  async function read(id) {
    const { data, error } = await client
      .from("startype_projects")
      .select(
        "*,startype_documents(snapshot),startype_members(user_id,role,display_name)",
      )
      .eq("id", id)
      .single();
    if (error)
      throw new Error(
        "Project unavailable. Your access may have changed, or the collaboration database needs setup.",
      );
    return {
      ...data,
      role: data.startype_members.find((m) => m.user_id === user?.id)?.role,
    };
  }
  function stop() {
    version++;
    if (channel) client.removeChannel(channel);
    channel = null;
    clearInterval(poll);
    poll = null;
  }
  async function load(id, confirmDiscard = false) {
    if (
      dirty &&
      (!confirmDiscard ||
        !confirm(
          "Replace your unsaved changes with the latest shared revision? Export a draft first if needed.",
        ))
    )
      return;
    const generation = version;
    const next = await read(id);
    if (generation !== version) return;
    const snapshot = validateSnapshot(next.startype_documents.snapshot);
    stop();
    project = next;
    dirty = false;
    hooks.apply(snapshot);
    renderBar();
    const current = version;
    channel = client
      .channel("startype:" + id + ":" + current)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "startype_projects",
          filter: "id=eq." + id,
        },
        () => refresh(),
      )
      .subscribe((status) => {
        if (current !== version) return;
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT")
          renderBar("Live connection interrupted; checking every 15 seconds");
        if (status === "SUBSCRIBED") {
          renderBar();
          refresh();
        }
      });
    poll = setInterval(refresh, 15000);
    if (dialog.open) dialog.close();
  }
  async function refresh() {
    if (!project || busy || refreshing || document.hidden) return;
    refreshing = true;
    const generation = version;
    try {
      const latest = await read(project.id);
      if (generation !== version) return;
      if (latest.revision > project.revision) {
        if (dirty) {
          renderBar(
            "A teammate saved changes. Export your draft, then load latest.",
          );
          return;
        }
        const snapshot = validateSnapshot(latest.startype_documents.snapshot);
        project = latest;
        hooks.apply(snapshot);
        renderBar();
        notify("Project updated from your collaborators.");
      }
    } catch (e) {
      if (generation === version)
        renderBar(
          "Connection or access unavailable. Your current draft is retained.",
        );
    } finally {
      refreshing = false;
    }
  }
  async function save() {
    if (!project || project.role === "viewer" || busy) return;
    busy = true;
    renderBar("Saving…");
    const generation = version;
    try {
      const snapshot = hooks.capture(false);
      const sent = JSON.stringify(snapshot);
      const revision = await rpc("startype_save", {
        p_id: project.id,
        p_revision: project.revision,
        p_snapshot: snapshot,
      });
      if (generation !== version) return;
      project.revision = revision;
      dirty = JSON.stringify(hooks.capture(false)) !== sent;
      renderBar();
      notify(
        dirty
          ? "Revision saved; newer local edits remain unsaved."
          : "Project saved for your collaborators.",
      );
    } catch (e) {
      if (generation !== version) return;
      if (e.message.includes("REVISION_CONFLICT"))
        renderBar(
          "A teammate saved first. Export your draft, then load latest.",
        );
      else {
        renderBar("Save failed — changes kept locally in this tab");
        notify(e.message);
      }
    } finally {
      busy = false;
      if (project) {
        const b = bar.querySelector("[data-save]");
        if (b) b.disabled = !dirty || project.role === "viewer";
      }
    }
  }
  function leave(reset=true) {
    stop();
    project = null;
    dirty = false;
    renderBar();
    if(reset) hooks.reset();
  }
  async function open() {
    dialog.innerHTML = `<button class="dialog-close icon-button" aria-label="Close sharing">×</button><div class="eyebrow">RESEARCH TOGETHER</div><h2>Share a project</h2><p>Invite collaborators to the same datasets, analysis settings and evidence reviews.</p><div id="collab-content"></div><p class="form-status" role="status" id="collab-status"></p><details class="offline-export"><summary>Export a separate copy</summary><p>Download the active target and review for an offline handoff.</p><button class="button" id="export-copy">Download research bundle</button><button class="button" id="export-project">Download full project draft</button></details>`;
    $(".dialog-close").onclick = () => dialog.close();
    $("#export-copy").onclick = hooks.exportBundle;
    if ($("#export-project"))
      $("#export-project").onclick = hooks.exportProject;
    if (!dialog.open) dialog.showModal();
    const content = $("#collab-content");
    if (!client || !user) {
      content.innerHTML = `<div class="collab-empty"><span class="feature-icon">◎</span><h3>Your team. One project.</h3><p>${!client ? "Shared projects use Supabase for accounts, permissions and synchronized data. The site owner needs to enable the collaboration database." : "Sign in to create a project or accept a collaborator’s invitation."}</p><button class="button primary" id="collab-signin">Sign in to collaborate</button></div>`;
      $("#collab-signin").onclick = () => {
        dialog.close();
        hooks.signIn();
      };
      return;
    }
    if (invite) {
      content.innerHTML = `<div class="collab-empty"><h3>You have a project invitation</h3><p>Join to access the datasets and reviews shared by the project owner.</p><button class="button primary" id="join-project">Join project</button><button class="text-button" id="dismiss-invite">Dismiss invitation</button></div>`;
      $("#join-project").onclick = () =>
        task(async () => {
          const id = await rpc("startype_join", { p_token: invite });
          invite = "";
          try {
            sessionStorage.removeItem("startype-invite");
          } catch {}
          await load(id, true);
        });
      $("#dismiss-invite").onclick = () => {
        invite = "";
        try {
          sessionStorage.removeItem("startype-invite");
        } catch {}
        open();
      };
      return;
    }
    if (project) {
      try {
        const latest = await read(project.id);
        project.startype_members = latest.startype_members;
      } catch {}
    }
    content.innerHTML = `${project ? `<section class="shared-current"><h3>${escape(project.name)}</h3><p>Revision ${project.revision} · ${escape(project.role)} access</p><div id="member-list"></div>${project.role === "owner" ? `<label>Invitation access<select id="invite-role"><option value="editor">Editor — analyze and save</option><option value="viewer">Viewer — view and export</option></select></label><button class="button primary" id="invite-create">Create invitation link</button><div id="invite-output"></div><p class="fineprint">Each link can be used once, within seven days. Send it only to your intended collaborator.</p><button class="text-button" id="revoke-invites">Revoke unused invitations</button>` : ""}</section>` : ""}${!project ? `<section class="collab-empty"><h3>${escape(hooks.projectName())}</h3><p>Enable collaboration for this project. Its datasets, reviews and trash will be saved to your account. Your local copy remains on this device.</p><button class="button primary" id="enable-sharing">Enable sharing</button></section>` : ""}`;
    $("#enable-sharing")?.addEventListener("click",()=>task(async()=>{
      const id=await rpc("startype_create",{p_name:hooks.projectName(),p_snapshot:hooks.capture(false)});
      await load(id);await open();
    }));
    if (project) {
      $("#member-list").innerHTML = project.startype_members
        .map(
          (m) =>
            `<div class="member-row"><span class="avatar">${escape(m.display_name.slice(0, 1).toUpperCase())}</span><span>${escape(m.display_name)}<small>${escape(m.role)}</small></span>${project.role === "owner" && m.role !== "owner" ? `<button class="text-button" data-remove="${escape(m.user_id)}">Remove</button>` : ""}</div>`,
        )
        .join("");
      dialog.querySelectorAll("[data-remove]").forEach(
        (b) =>
          (b.onclick = () =>
            task(async () => {
              await rpc("startype_remove_member", {
                p_id: project.id,
                p_user: b.dataset.remove,
              });
              const updated = await read(project.id);
              project.startype_members = updated.startype_members;
              if (!dirty) project.revision = updated.revision;
              await open();
            })),
      );
      if (project.role === "owner") {
        $("#invite-create").onclick = () =>
          task(async () => {
            const token = await rpc("startype_invite", {
              p_id: project.id,
              p_role: $("#invite-role").value,
            });
            const link =
              location.href.split("#")[0].split("?")[0] + "#join=" + token;
            $("#invite-output").innerHTML =
              '<label>Invitation link<input id="invite-link" readonly></label><button class="button" id="copy-invite">Copy invitation</button>';
            $("#invite-link").value = link;
            $("#copy-invite").onclick = () =>
              task(async () => {
                await navigator.clipboard.writeText(link);
                $("#collab-status").textContent = "Invitation copied.";
              });
          });
        $("#revoke-invites").onclick = () =>
          task(async () => {
            await rpc("startype_revoke_invites", { p_id: project.id });
            $("#invite-output").replaceChildren();
            $("#collab-status").textContent = "Unused invitations revoked.";
          });
      }
    }
  }

  async function task(action) {
    if (busy) return;
    busy = true;
    const generation = version;
    try {
      $("#collab-status").textContent = "Working…";
      await action();
      if (dialog.open && generation === version)
        $("#collab-status").textContent = "Done.";
    } catch (e) {
      if ($("#collab-status")) $("#collab-status").textContent = e.message;
    } finally {
      busy = false;
    }
  }
  window.addEventListener("focus", refresh);
  window.addEventListener("beforeunload", (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
  return {
    open,
    openProject: id=>load(id,true),
    async list(){
      const {data,error}=await client.from("startype_projects").select("id,name,revision,updated_at,owner_id").order("updated_at",{ascending:false});
      if(error)throw error;return data;
    },
    async history(){
      const {data,error}=await client.from("startype_history").select("revision,created_at,snapshot").eq("project_id",project.id).order("revision",{ascending:false}).limit(20);
      if(error)throw error;return data;
    },
    disconnect(){
      if(busy){notify("Wait for the project operation to finish.");return false;}
      if(dirty&&!confirm("Leave this project and discard unsaved changes? Export a draft from History first if needed."))return false;
      leave(false);return true;
    },
    get info(){return project;},
    save,
    markDirty,
    get active() {
      return !!project;
    },
    get readOnly() {
      return project?.role === "viewer";
    },
    get dirty() {
      return dirty;
    },
    setUser(next) {
      if (user?.id !== next?.id && project) leave();
      user = next;
    },
    acceptLink(token) {
      if (!/^[a-f0-9]{64}$/.test(token)) return;
      invite = token;
      try {
        sessionStorage.setItem("startype-invite", token);
      } catch {}
      open();
    },
  };
}
