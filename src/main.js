import { projectVerdict } from "./verdict.js";
import { catalogueAnalysisView, catalogueResultsView, catalogueContextBanner } from "./catalog-demo.js";
import {discoverWorkflow} from "./discover-workflow.js";
import {setupProjectFilter} from "./project-filter.js";
import {scienceView, setupScience} from "./science-view.js";
import "./style.css";
import "./investigation.css";
import {bindField} from './field.js'
import {bindResearch,researchView} from './research.js'
import {guidance} from './guidance.js'
import {queue} from './queue.js'
import {archiveView,bindArchive,bindContext} from './archive.js'
import {comparison,drawComparison} from './compare.js'
import {findTargets,card,facts} from './investigation.js'
import {
  demoData,
  demoCollection,
  demoEvidence,
  summarize,
  median,
  fold,
  binPhase,
} from "./science.js";
import { importFile } from "./files.js";
import { projectStore, saved, save } from "./storage.js";
import { auth, authAction } from "./auth.js";
import { createCollaboration } from "./collaboration.js";
import { newProject, reviseProject, initializeProjects } from "./project-library.js";
import { projectDashboard, newProjectView, historyView, trashView, accountView, sidebarView, emptyView } from "./project-views.js";
import { encodeSnapshot, validateSnapshot } from "./project-state.js";
import { setupAppearance, setupDraggableAgent } from "./ui-controls.js";
import {
  renderAnalysis,
  overviewPlots,
  plot,
  colors,
  purgePlots,
} from "./plots.js";
const $ = (s) => document.querySelector(s);
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const glyph = {
  home: "⌂",
  analysis: "◉",
  upload: "↥",
  results: "▤",
  overview: "◇",
};
const pages = { home: "Mission", projects: "Projects", overview: "Technology" };
const sections = {queue:"Review queue",analysis:"Star analysis",upload:"Import data",results:"Results & evaluation",history:"History",trash:"Trash",account:"Account"};
let library=[], currentProject=null, projectTrash=[], cloudProjects=[], cloudHistory=[], cloudError="", ready=false, saveQueue=Promise.resolve(), routeSerial=0, localSaving=0, saveFailure=false;
const projectHref=(section="analysis",id=currentProject?.id)=>id?`#project/${encodeURIComponent(id)}/${section}`:"#projects";
let theme = saved("theme", "gradient");
if (!["light", "dark", "gradient"].includes(theme)) theme = "gradient";
document.documentElement.dataset.theme = theme;
let collection = [],
  active = null,
  view = "home",
  session = null,
  authMode = "login",
  periodResult = null,
  searchJob = 0,
  uploadBusy = false,
  aiBusy = false;
let agentContextKey = "workspace";
let settings = {
  period: 1,
  epoch: 0,
  normalize: true,
  bins: true,
  quality: true,
};
const worker = new Worker(new URL("./period.worker.js", import.meta.url), {
  type: "module",
});
const app = $("#app");
app.innerHTML = `<header class="topbar"><a href="#home" class="brand" aria-label="StarType home"><img src="${import.meta.env.BASE_URL}favicon.svg" alt=""/><span>StarType<small>STELLAR RESEARCH</small></span></a><nav aria-label="Main navigation">${Object.entries(
  pages,
)
  .map(([key, name]) => `<a href="#${key}" data-nav="${key}">${name}</a>`)
  .join(
    "",
  )}</nav><div id="project-breadcrumb" class="project-breadcrumb" hidden></div><div class="top-actions"><span id="new-project-link" hidden></span><a class="button small" id="project-history" hidden>History</a><button class="button primary small" id="share" hidden>Share</button><div class="theme-control"><button class="icon-button theme-toggle" id="theme-toggle" aria-label="Change color theme" aria-expanded="false" aria-controls="theme-menu"><svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor"/></svg><span class="theme-tooltip" id="theme-tooltip"></span></button><div id="theme-menu" class="theme-menu" hidden aria-label="Color themes"><button data-theme="light"><i class="theme-swatch white"></i>White</button><button data-theme="dark"><i class="theme-swatch dark"></i>Dark</button><button data-theme="gradient"><i class="theme-swatch gradient"></i>Gradient</button></div></div><button class="button small" id="sign-in">Sign in</button></div></header>
<div class="app-layout"><aside id="project-sidebar" class="project-sidebar" aria-label="Project navigation" hidden></aside><div class="workspace" id="workspace"><main id="main" tabindex="-1"></main><aside id="assistant" class="assistant" hidden aria-label="Astropedia"><div class="assistant-head"><span class="ai-symbol">✦</span><div><strong>Astropedia</strong><small id="ai-mode">Analysis companion</small></div><button class="icon-button" id="close-ai" aria-label="Close Astropedia">×</button></div><div class="context-chip"><span>WORKING WITH</span><strong id="ai-target"></strong></div><div id="chat" class="chat" aria-live="polite"><div class="message assistant-message">Ask about this workspace or open a dataset to investigate its signal and evidence.</div></div><div class="suggestions"><button data-prompt="Show the periodogram">Period search</button><button data-prompt="Explain this light curve">Explain the signal</button><button data-prompt="Set period to 2.0542 days">Fold at 2.0542 d</button></div><form id="chat-form"><label class="sr-only" for="chat-input">Ask Astropedia</label><textarea id="chat-input" rows="2" maxlength="2000" placeholder="Ask about this workspace…" required></textarea><div class="chat-tools"><span id="ai-service-label"></span><button class="button primary small" id="send-ai" type="submit">Send</button></div></form></aside></div></div>
<button id="open-ai" class="ai-fab"><span>✦</span> Astropedia</button><footer><span>© ${new Date().getFullYear()} Chinese Academy of Sciences. All rights reserved.</span></footer><div id="toast" role="status" aria-live="polite"></div>
<dialog id="auth-dialog"><button class="dialog-close icon-button" data-close="auth-dialog" aria-label="Close sign-in">×</button><img class="auth-logo" src="${import.meta.env.BASE_URL}favicon.svg" alt="StarType"/><h2 id="auth-title">Welcome to StarType</h2><p id="auth-subtitle">Sign in to your research account.</p><button class="button google" id="google-login"><b>G</b> Continue with Google</button><div class="divider">or continue with email</div><form id="auth-form"><label id="email-label">Email address<input id="email" type="email" autocomplete="email" placeholder="you@institution.edu" required></label><label id="password-label">Password<input id="password" type="password" minlength="8" autocomplete="current-password" required placeholder="At least 8 characters"></label><p class="form-status" id="auth-status" role="status"></p><button class="button primary full" id="auth-submit">Sign in</button></form><button class="text-button" id="forgot">Forgot password?</button><p class="auth-switch"><span id="auth-question">Don’t have an account?</span> <button class="text-button" id="toggle-auth">Create account</button></p></dialog>
`;
let projectReviews = {};
let reviewDraft = null, reviewTimer=null;
function toast(message) {
  $("#toast").textContent = message;
  $("#toast").classList.add("visible");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $("#toast").classList.remove("visible"), 5000);
}
function heading(kicker, title, description, action = "") {
  return `<div class="page-heading"><div><div class="eyebrow">${kicker}</div><h1>${title}</h1><p>${description}</p></div>${action}</div>`;
}
function badge() {
  return `<span class="badge ${active.demo ? "demo" : ""}">${active.demo ? "Demonstration data" : "Uploaded data"}</span>`;
}
function selector() {
  return `<label class="target-selector"><span>Target dataset</span><input ${collection.length<2?"hidden":""} type="search" id="target-query" placeholder="Filter by name or source ID" aria-label="Filter project targets"><select ${collection.length<2?"disabled":""} id="target-select" aria-label="Select target">${collection.map((d) => `<option value="${esc(d.id)}" ${d.id === active.id ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></label>`;
}
function home() {
  return `<section class="hero"><div class="hero-copy"><div class="eyebrow"><span class="live-orbit"></span> YOUR WINDOW INTO STELLAR DATA</div><h1>Find the signal.<br><span>Understand the star.</span></h1><p class="hero-purpose">Identify Stars with Machine Learning<br><span>Classify the unknown stars</span></p><p class="hero-description">A workspace for stellar light curves, explainable classification and the evidence behind every candidate.</p><div class="hero-buttons"><a class="button primary" href="#projects">Explore projects</a><a class="button glass" href="#new">Create a new project</a></div><div class="hero-support"><span>Light curves</span><span>Classification evidence</span><span>Human review</span></div></div><div class="hero-art" role="img" aria-label="Artist’s illustration of an eclipsing binary system"><img src="${import.meta.env.BASE_URL}binary-system.png" alt=""/><div class="orbital-label"><span class="status-dot"></span> EXPLORE AN ECLIPSING SYSTEM</div><div class="signal-card"><div><span>Phase-folded light curve</span><span class="tiny-tag">DEMO</span></div><div class="mini-signal" id="hero-plot"></div><div class="signal-foot"><span>Primary eclipse</span><span>P = 2.0542 days</span></div></div></div></section>${discoverWorkflow()}<section class="collaboration-section"><div class="collaboration-copy"><div class="eyebrow">SCIENCE IS A SHARED PROCESS</div><h2>One project.<br>Many perspectives.</h2><p>Bring your team into the same research workspace. Share the observations, compare interpretations and build a traceable evidence record together.</p><ul><li>Invite editors or viewers with a private invitation.</li><li>Save datasets, trial periods and review notes to your project.</li><li>Receive teammates’ saved updates without leaving the analysis.</li></ul><a class="button primary" href="#projects">Explore collaborative projects</a><p class="fineprint">Shared projects require sign-in. Conflicting saves preserve your draft for review.</p></div><div class="collaboration-diagram" role="img" aria-label="Three collaborators connect to one shared StarType project containing data, plots and reviews. Saved changes synchronize across the team."><div class="collab-person person-a"><span class="avatar">A</span><span>Observer<small>Uploads data</small></span></div><div class="collab-person person-b"><span class="avatar">B</span><span>Analyst<small>Investigates signals</small></span></div><div class="collab-person person-c"><span class="avatar">C</span><span>Reviewer<small>Assesses evidence</small></span></div><svg class="collab-connectors" viewBox="0 0 600 450" preserveAspectRatio="none" aria-hidden="true"><path d="M115 80 C115 155 240 135 300 175M485 80 C485 155 360 135 300 175M300 365L300 285"/></svg><div class="shared-hub"><span class="hub-orbit">✧</span><strong>Shared StarType project</strong><div><span>Data</span><span>Plots</span><span>Reviews</span></div></div><div class="sync-caption">Synchronized revisions · Protected access</div></div></section>`;
}
function verdictSummary(){
  const verdict=projectVerdict(collection,active,currentProject?.catalogSummary);
  const baseline=active?summarize(active.points).baseline:null;
  const cells=[
    ['Verdict',verdict.label,verdict.status,'verdict-card'],
    ['Number of samples',verdict.samples.toLocaleString(),verdict.sampleNote],
    ['Observations',verdict.observations===null?'—':verdict.observations.toLocaleString(),verdict.observationNote],
    ['Time baseline',baseline===null?'—':`${baseline.toFixed(2)} days`,active?'Measured span':'No light curve loaded'],
    ['Trial period',active?`${settings.period.toFixed(4)} days`:'—',active?'Exploratory setting':'Not applicable'],
    ['Quality flags',verdict.qualityFlags===null?'—':verdict.qualityFlags.toLocaleString(),active?.hasFlags?'Flagged measurements':'Not assessed'],
  ];
  return `<div class="verdict-summary" aria-label="Project analysis summary">${cells.map(([label,value,note,style])=>`<div class="${style||''}"><span>${esc(label)}</span><strong ${label==='Trial period'?'id="period-metric"':''}>${esc(value)}</strong><small>${esc(note)}</small></div>`).join('')}</div>`;
}
function analysis() {
  if(currentProject?.catalogSummary&&!active) return `${heading("STELLAR WORKSPACE","Gaia DR3 catalog snapshot","Explore the supplied aggregate counts before examining individual light curves.")}${verdictSummary()}${catalogueAnalysisView(projectHref("upload"),projectHref("results"))}`;
  if(!active) return `${heading("STELLAR WORKSPACE","Star analysis","Import observations to begin this project.")}${verdictSummary()}${emptyView(projectHref("upload"))}`;
  const stats = summarize(active.points);
  const evidence = demoEvidence(active);
  return `${heading("STELLAR WORKSPACE", "Star analysis", "Investigate the measurements, then assess the interpretation.", `<div class="analysis-actions"><a class="button" href="${projectHref("upload")}">↥ Import data</a><button class="button" data-ai>✦ Discuss with Astropedia</button></div>`)}<div class="dataset-bar">${selector()}${badge()}<span class="dataset-source">${esc(active.source)}</span><button class="text-button" id="export-data">Export data</button></div>${verdictSummary()}${currentProject?.catalogSummary?catalogueContextBanner():""}<form id="controls" class="analysis-controls"><label>Period (days)<input id="period" type="number" min="0.000001" step="any" value="${settings.period}" required></label><label>Epoch (input time)<input id="epoch" type="number" step="any" value="${settings.epoch}" required></label><button class="button primary small">Apply</button><label class="check"><input id="normalize" type="checkbox" ${settings.normalize ? "checked" : ""}> Normalize flux</label><label class="check"><input id="bins" type="checkbox" ${settings.bins ? "checked" : ""}> Median bins</label><label class="check"><input id="quality" type="checkbox" ${active.hasFlags?"":"disabled"} ${settings.quality ? "checked" : ""}> Exclude flagged</label></form>${comparison(active,collection.filter(d=>d!==active),esc)}<article class="chart-panel main-chart"><div class="panel-heading"><div><h2>Phase-folded light curve</h2><p>${active.demoType === "PMS" ? "Inspect the repeating variability pattern." : "Compare the primary and secondary minima."}</p></div><span class="legend"><i></i> Measurements <i class="purple"></i> Median bins</span></div><div id="phase-plot" class="plot large-plot"></div><div class="plot-note">Drag to zoom · Hover for measurements · Double-click to reset · Camera icon to save</div></article><div class="chart-grid"><article class="chart-panel"><div class="panel-heading"><div><h2>Time-series photometry</h2><p>Check gaps, trends and individual events.</p></div></div><div id="time-plot" class="plot"></div></article><article class="chart-panel"><div class="panel-heading"><div><h2>Lomb–Scargle periodogram</h2><p id="period-status">Searching trial frequencies…</p></div></div><form id="search-range" class="range-controls"><label>Min days<input name="min" type="number" min="0.000001" step="any" value="${Math.max(0.01, stats.baseline / 200).toFixed(3)}" required></label><label>Max days<input name="max" type="number" min="0.000002" step="any" value="${Math.max(0.03, stats.baseline / 2).toFixed(3)}" required></label><button class="button small">Search</button></form><div id="period-plot" class="plot"></div><button id="apply-peak" class="text-button" disabled>Use strongest peak</button></article><article class="chart-panel"><div class="panel-heading"><div><h2>Phase-bin residuals</h2><p>Scatter around the nearest median bin, without a physical model fit.</p></div></div><div id="residual-plot" class="plot"></div></article>${card(active,esc,projectHref("results"))}</div>`;
}
function upload() {
  return `${heading("PROJECT DATA", "Import data", "Add more light curves or import a revised dataset. Existing datasets remain unchanged.",`<a class="button" href="${projectHref("analysis")}">Back to analysis</a>`)}${collab.readOnly?"":archiveView+researchView}<div class="upload-layout"><section><label id="drop-zone" class="drop-zone"><input id="files" type="file" multiple accept=".csv,.tsv,.txt,.json,.fits,.fit,.fts,.zip"><span class="upload-symbol">↥</span><h2>Drop your files here</h2><p>or select files from your computer</p><span class="formats">CSV · TSV · FITS · JSON · ZIP</span><span class="fineprint">20 MB per file · 50,000 points per light curve</span></label><div id="upload-status" role="status" class="upload-status"></div><div class="panel-heading uploaded-heading"><h2>Your datasets</h2><span>${collab.active ? "Shared project · save to synchronize" : "Stored in this browser"}</span></div><div class="file-list">${collection.map((d) => `<div class="file-row"><span class="file-icon">▤</span><div><strong>${esc(d.name)}</strong><small>${d.points.length.toLocaleString()} measurements · ${d.demo ? "synthetic example" : "uploaded"}${d.discarded ? " · " + d.discarded + " invalid rows removed" : ""}</small></div><button class="button small" data-open="${esc(d.id)}">Analyze</button><button class="icon-button" data-delete="${esc(d.id)}" aria-label="Move ${esc(d.name)} to trash">×</button></div>`).join("")}</div></section><aside class="upload-guide"><div class="eyebrow">DATA GUIDE</div><h2>Start with time and flux.</h2><p>Use numeric time in days and measured flux. Keep the original time reference consistent within a dataset.</p><div class="schema"><div><b>time</b><span>Required · days</span></div><div><b>flux</b><span>Required · linear flux</span></div><div><b>flux_err</b><span>Optional · flux uncertainty</span></div><div><b>quality</b><span>Optional · zero means usable</span></div></div><p>FITS support covers scalar columns in binary tables, including TESS TIME and PDCSAP_FLUX. Image cubes and vector columns require conversion.</p><p>ZIP archives can contain up to 25 supported files, with a 50 MB expanded limit.</p><button class="button" id="sample">Download example CSV</button><p class="fineprint">${collab.active ? "Uploaded data joins this project when you save. Members can view or download shared data." : "Uploads stay on this device until you create a shared project."} Astropedia receives the visible analysis summary only when you send a message.</p></aside></div>`;
}
function results() {
  if(currentProject?.catalogSummary&&!active) return `${heading("RESULTS & EVALUATION","Gaia DR3 results & evaluation","Keep catalogue totals, candidate counts and confirmation status distinct.")}${verdictSummary()}${catalogueResultsView(projectHref("analysis"))}`;
  if(!active) return `${heading("RESULTS & EVALUATION","Results & evaluation","Add a dataset to build an evidence record.")}${verdictSummary()}${emptyView(projectHref("upload"))}`;
  const note = getReview(active.id);
  const evidence = demoEvidence(active);
  return `${heading("CLASSIFICATION & EVIDENCE", "A result you can investigate.", "Keep the source, interpretation and review decision together.", "")}<div class="dataset-bar">${selector()}${badge()}</div>${verdictSummary()}${currentProject?.catalogSummary?catalogueContextBanner():""}${active.identity?.match(/^(Source|Gaia DR3) \d+$/)?researchView:""}<div class="evidence-layout"><section><article class="result-summary"><div class="eyebrow">${active.demo ? "ILLUSTRATIVE CLASSIFICATION" : "CLASSIFIER NOT RUN"}</div><h2>${evidence ? esc(evidence.title) : "Model classification pending"}</h2><p>${evidence ? esc(evidence.description + " All displayed scores are illustrative.") : "The uploaded measurements are available for diagnostics. A trained classifier has not been run on this dataset."}</p><div class="score-grid"><div><small>V · Variability</small><strong>${evidence ? esc(evidence.variability) : "Unassigned"}</strong></div><div><small>M · Eclipse morphology</small><strong>${evidence ? esc(evidence.morphology) : "—"}</strong></div><div><small>P(PMS) · Youth</small><strong>${evidence ? esc(evidence.youth) : "—"}</strong></div></div></article><article class="chart-panel"><div class="panel-heading"><div><h2>Source and reproducibility</h2><p>The data behind the decision.</p></div></div><dl class="provenance"><div><dt>Source</dt><dd>${esc(active.source)}</dd></div><div><dt>Dataset identifier</dt><dd>${esc(active.id)}</dd></div><div><dt>Measurements</dt><dd>${active.points.length.toLocaleString()}</dd></div><div><dt>Period / epoch</dt><dd>${settings.period.toFixed(5)} d / ${settings.epoch.toFixed(5)}</dd></div><div><dt>Model execution</dt><dd>${active.demo ? "Illustrative record" : "Research backend not connected"}</dd></div></dl><a class="button" href="${projectHref("analysis")}">Inspect the plots</a></article><article class="chart-panel"><div class="panel-heading"><div><h2>Reported classifier benchmark</h2><p>Source study · nested cross-validation · separate task-specific samples.</p></div></div><div id="validation-plot" class="plot"></div><p class="fineprint">M recovered 45% of known eclipsing binaries at its tuned threshold. Balanced accuracy alone does not describe candidate recovery.</p></article></section><aside class="review-panel"><div class="eyebrow">PROJECT NOTES</div><h2>Candidate disposition</h2><form id="review-form"><label>Decision<select id="review-status">${["Pending", "Keep", "Reject", "Defer"].map((v) => `<option ${v === note.status ? "selected" : ""}>${v}</option>`).join("")}</select></label><label>Reason and supporting evidence<textarea id="review-text" rows="7" maxlength="5000" placeholder="What supports the interpretation? What needs follow-up?">${esc(note.text)}</textarea></label><button class="button primary full">Save disposition</button><p id="review-saved" role="status" class="fineprint">${note.updated ? "Saved " + new Date(note.updated).toLocaleString() : "Save your assessment to this project."}</p></form><div class="review-checks"><h3>Review considerations</h3><p>Repeatability of minima</p><p>Period aliases and harmonic ambiguity</p><p>Membership, blending and quality flags</p><p>Independent evidence of youth</p></div><button class="button full" data-ai>✦ Discuss with Astropedia</button></aside></div>`;
}
function overview(){return scienceView();}
function render() {
  purgePlots();
  document.querySelector("footer").hidden=view!=="home";
  document.body.classList.toggle("in-project",!!currentProject);
  $("#project-sidebar").hidden=!currentProject;
  $("#project-sidebar").innerHTML=currentProject?sidebarView(currentProject,view,collection.length,projectTrash.length):"";
  $("#project-breadcrumb").hidden=!currentProject;
  $("#project-breadcrumb").innerHTML=currentProject?`<a href="#projects">Projects</a><span>/</span><strong>${esc(currentProject.name)}</strong>`:"";
  $(".topbar nav").hidden=!!currentProject;
  $("#new-project-link").hidden=true;
  $("#project-history").hidden=$("#share").hidden=!currentProject;
  $("#project-history").href=projectHref("history");
  $("#sign-in").hidden=!!currentProject;
  $("#open-ai").hidden=!$("#assistant").hidden;
  const views={queue:()=>heading("RESEARCH WORKSPACE","Review queue",collab.active?"Submit an independent assessment to reveal team decisions. Assignments sync with saved revisions.":"Local assessments stay on this device. Agreement does not confirm a classification.")+'<div id="review-list" role="region" aria-label="Reviews">Loading…</div>',home,analysis,upload,results,overview,projects:()=>projectDashboard(library,cloudProjects,cloudError,!!session,session?.user?.id),new:newProjectView,history:()=>historyView(collab.active?cloudHistory:currentProject.history,collab.readOnly,collab.active),trash:()=>trashView(projectTrash,collab.readOnly),account:()=>accountView(session,saved("display-name",""))};
  $("#main").innerHTML=(views[view]||home)();
  document
    .querySelectorAll("[data-nav]")
    .forEach((a) =>
      a.setAttribute("aria-current", a.dataset.nav === view ? "page" : "false"),
    );
  syncAgentContext();
  bindPage();
  if (collab.readOnly) {
    document
      .querySelectorAll(
        "#review-form input,#review-form select,#review-form textarea,#review-form button,#files,[data-delete]",
      )
      .forEach((el) => (el.disabled = true));
    if ($("#review-saved"))
      $("#review-saved").textContent = "Viewer access · review is read-only";
  }
  if (view === "analysis" && active) {
    renderAnalysis(active, settings, periodResult);
    if (!periodResult) searchPeriod();
    else {
      $("#period-status").textContent =
        `Strongest peak ${periodResult.peak.period.toFixed(4)} d · ${periodResult.used.toLocaleString()} points used`;
      $("#apply-peak").disabled = false;
    }
  }
  if (view === "results" && active) overviewPlots();
  if(view==='analysis'&&pendingTool){const job=pendingTool;pendingTool=null;if(job.id===active?.id&&job.project===currentProject.id)inspect(job.mode)}
  if (view === "home") {
    const c = colors(),
      demo = demoData(),
      points = binPhase(fold(demo.points, demo.period, demo.epoch), 160);
    plot(
      "hero-plot",
      [
        {
          x: points.map((p) => p.phase),
          y: points.map((p) => p.flux),
          mode: "lines",
          type: "scatter",
          line: { color: c.accent, width: 2 },
        },
      ],
      "",
      "",
      {
        margin: { l: 4, r: 4, t: 4, b: 4 },
        xaxis: { visible: false },
        yaxis: { visible: false },
        height: 100,
      },
    );
  }
}
function choose(id) {
  const next = collection.find((d) => d.id === id);
  if (!next) {active=null;periodResult=null;searchJob++;return;}
  captureReviewDraft();
  active = next;
  reviewDraft = null;
  settings = {
    ...settings,
    period: next.period || 1,
    epoch: next.epoch ?? next.points[0].time,
    quality: next.hasFlags && next.points.filter((p) => p.quality === 0).length >= 10,
  };
  periodResult = null;
  searchJob++;
}
function searchPeriod(min, max) {
  const points = settings.quality
    ? active.points.filter((p) => p.quality === 0)
    : active.points;
  const baseline = points.at(-1)?.time - points[0]?.time;
  const form = $("#search-range");
  min =
    min ?? (Number(form?.elements.min.value) || Math.max(0.01, baseline / 200));
  max =
    max ?? (Number(form?.elements.max.value) || Math.max(0.03, baseline / 2));
  if (!(min > 0 && max > min)) {
    toast("Enter a positive period range with maximum greater than minimum.");
    return;
  }
  searchJob++;
  $("#period-status").textContent = "Searching trial frequencies…";
  $("#apply-peak").disabled = true;
  worker.postMessage({ id: searchJob, points, min, max });
}
worker.onmessage = ({ data }) => {
  if (data.id !== searchJob) return;
  if (data.error) {
    toast(data.error);
    return;
  }
  periodResult = data.result;
  if (view === "analysis" && active) {
    renderAnalysis(active, settings, periodResult);
    $("#period-status").textContent =
      `Strongest peak ${periodResult.peak.period.toFixed(4)} d · ${periodResult.used.toLocaleString()} points used`;
    $("#apply-peak").disabled = false;
  }
};
function applySettings(period, epoch) {
  if (!Number.isFinite(period) || period <= 0 || !Number.isFinite(epoch)) {
    toast("Enter a positive period and a finite epoch.");
    return false;
  }
  settings.period = period;
  settings.epoch = epoch;
  if (!collab.readOnly) {
    active.period = period;
    active.epoch = epoch;
    persistProject("Updated trial period").catch(()=>{});
  }
  if (view === "analysis" && active) {
    renderAnalysis(active, settings, periodResult);
    $("#period").value = period;
    $("#epoch").value = epoch;
    $("#period-metric").textContent = `${period.toFixed(4)} days`;
  }
  syncAgentContext();
  return true;
}
function bindPage() {
 bindField(active,plot,colors)
 bindContext(active,esc,download)
 bindResearch(esc,download,active)
 if(view==='queue')queue({root:$('#review-list'),data:collection,collab,client:auth,save:persistProject,open:id=>{choose(id);location.hash=projectHref('analysis')},esc,download,revision:()=>currentProject.revision}).catch(e=>toast(e.message))
 bindArchive(esc,async d=>{
 if(collab.readOnly||!currentProject||view!=='upload')return
 encodeSnapshot([...collection,d],projectReviews,projectTrash)
 collection.push(d);choose(d.id);await persistProject('Imported TESS observation')
 if(active===d)location.hash=projectHref('analysis')
 })
 const comparisonPanel=$('#comparison')
 if(comparisonPanel)comparisonPanel.ontoggle=comparisonPanel.onchange=()=>{if(comparisonPanel.isConnected&&comparisonPanel.open)drawComparison(active,collection,settings,plot,colors)}
 const query=$("#target-query")
 if(query) {
 query.oninput=()=>{const matches=findTargets(collection,query.value);$("#target-select").innerHTML='<option value="">'+matches.length+' matches · Select target</option>'+matches.map(d=>'<option value="'+esc(d.id)+'">'+esc(d.name)+'</option>').join('')}
 query.onkeydown=e=>{if(e.key==='Enter'&&$("#target-select").options.length===2){choose($("#target-select").options[1].value);render()}}
 }
 document.querySelectorAll('[data-focus]').forEach(b=>b.onclick=()=>document.getElementById(b.dataset.focus)?.scrollIntoView({block:'center'}))
 if($('#save-card'))$('#save-card').onclick=async()=>{
 const d=active, record={id:d.id,identity:d.identity,source:d.source,spatial:d.spatial,demo:d.demo,settings:{...settings},facts:facts(d),review:getReview(d.id),created:d.created,assessments:d.decisions||[],modelRun:null}
 if(collab.active){
 const {data,error}=await auth.rpc('startype_review_list',{p_id:collab.info.id})
 if(error){toast('Review history unavailable. Retry before exporting.');return}
 record.assessments=data.filter(r=>r.dataset===d.id)
 }
 if(d===active)download('evidence.json',JSON.stringify(record,null,2))
 }
  $("#target-select")?.addEventListener("change", (e) => {
    if(!e.target.value)return;choose(e.target.value);
    render();
  });
  document.querySelectorAll("[data-ai]").forEach((b) => (b.onclick = openAI));
  $("#home-ai")?.addEventListener("click", openAI);
  bindProjectViews();
  $("#review-form")?.addEventListener("input", () => {
    captureReviewDraft();
    if(collab.active)collab.markDirty();
    else {clearTimeout(reviewTimer);reviewTimer=setTimeout(()=>{reviewTimer=null;persistProject("Updated review").catch(()=>{});},600);}
  });
  $("#controls")?.addEventListener("submit", (e) => {
    e.preventDefault();
    applySettings(Number($("#period").value), Number($("#epoch").value));
  });
  for (const key of ["normalize", "bins", "quality"])
    $("#" + key)?.addEventListener("change", (e) => {
      if (
        key === "quality" &&
        e.target.checked &&
        active.points.filter((p) => p.quality === 0).length < 10
      ) {
        e.target.checked = false;
        toast(
          "Fewer than 10 unflagged points. Keep flagged points visible to inspect this dataset.",
        );
        return;
      }
      settings[key] = e.target.checked;
      renderAnalysis(active, settings, periodResult);
      if (key === "quality") searchPeriod();
    });
  $("#search-range")?.addEventListener("submit", (e) => {
    e.preventDefault();
    searchPeriod(
      Number(e.target.elements.min.value),
      Number(e.target.elements.max.value),
    );
  });
  $("#apply-peak")?.addEventListener("click", () => {
    applySettings(periodResult.peak.period, settings.epoch);
    toast(
      "Trial period updated. Inspect aliases and half/double-period solutions.",
    );
  });
  $("#files")?.addEventListener("change", (e) => handleFiles(e.target.files));
  const drop = $("#drop-zone");
  if (drop) {
    drop.ondragover = (e) => {
      e.preventDefault();
      drop.classList.add("dragging");
    };
    drop.ondragleave = () => drop.classList.remove("dragging");
    drop.ondrop = (e) => {
      e.preventDefault();
      drop.classList.remove("dragging");
      handleFiles(e.dataTransfer.files);
    };
  }
  document.querySelectorAll("[data-open]").forEach(
    (b) =>
      (b.onclick = () => {
        choose(b.dataset.open);
        location.hash = projectHref("analysis");
      }),
  );
  document.querySelectorAll("[data-delete]").forEach(
    (b) =>
      (b.onclick = async () => {
        const id = b.dataset.delete;
        if(collab.readOnly)return;
        captureReviewDraft();
        const dataset=collection.find(d=>d.id===id);
        projectTrash.unshift({dataset,review:getReview(id),deletedAt:new Date().toISOString()});
        collection=collection.filter(d=>d.id!==id);delete projectReviews[id];
        $("#main").replaceChildren();
        if(active?.id===id)choose(collection[0]?.id);
        await persistProject("Moved dataset to trash");render();

      }),
  );
  $("#sample")?.addEventListener("click", () =>
    download("startype-example.csv", csv(demoData()), "text/csv"),
  );
  $("#export-data")?.addEventListener("click", () =>
    download("startype-light-curve.csv", csv(active), "text/csv"),
  );
  $("#review-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const decision = {
      status: $("#review-status").value,
      text: $("#review-text").value,
      updated: new Date().toISOString(),
    };
    if (collab.readOnly) return;
    clearTimeout(reviewTimer);reviewTimer=null;projectReviews[active.id]=decision;reviewDraft=null;
    persistProject("Saved review").then(()=>{if(collab.active)collab.save();else toast("Review saved to this project.");}).catch(()=>{});
  });
}
async function handleFiles(files) {
  if (uploadBusy || collab.readOnly) return;
  uploadBusy = true;
  const status = $("#upload-status");
  status.textContent = "Validating files…";
  const messages = [];
  try {
    if (files.length > 25) throw new Error("Select at most 25 files at once.");
    for (const file of files) {
      try {
        const imported = await importFile(file);
        encodeSnapshot([...collection,...imported],projectReviews,projectTrash);
        for (const d of imported) {
          collection.push(d);
          if (d.review) {
            projectReviews[d.id] = d.review;
          }
        }
        if(!active)choose(collection[0]?.id);
        await persistProject("Uploaded datasets");
        messages.push(`${file.name}: imported ${imported.length} dataset(s).`);
      } catch (e) {
        messages.push(`${file.name}: ${e.message}`);
      }
    }
    render();
    if ($("#upload-status"))
      $("#upload-status").textContent = messages.join("\n");
    else toast(messages.join(" "));
  } catch (e) {
    status.textContent = e.message;
  } finally {
    uploadBusy = false;
  }
}
function csv(d) {
  return (
    "time,flux,flux_err,quality\n" +
    d.points
      .map((p) =>
        [
          p.time,
          p.flux,
          Number.isFinite(p.error) ? p.error : "",
          p.quality,
        ].join(","),
      )
      .join("\n")
  );
}
function download(name, value, type = "application/json") {
  const url = URL.createObjectURL(new Blob([value], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function openAI() {
  $("#assistant").hidden = false;
  $("#workspace").classList.add("with-ai");
  $("#open-ai").hidden = true;
  setTimeout(() => window.dispatchEvent(new Event("resize")), 50);
  $("#chat-input").focus();
}
setupDraggableAgent($("#open-ai"), openAI);
$("#close-ai").onclick = () => {
  $("#assistant").hidden = true;
  $("#workspace").classList.remove("with-ai");
  $("#open-ai").hidden = false;
  window.dispatchEvent(new Event("resize"));
};
setupAppearance(theme, (next) => {
  captureReviewDraft();
  theme = next;
  document.documentElement.dataset.theme = theme;
  save("theme", theme);
  render();
});
function authModal(mode = "login") {
  authMode = mode;
  const create = mode === "create",
    reset = mode === "reset",
    recover = mode === "recover";
  $("#auth-title").textContent = create
    ? "Create your account"
    : reset
      ? "Reset your password"
      : recover
        ? "Choose a new password"
        : "Welcome to StarType";
  $("#auth-subtitle").textContent = create
    ? "Create an account with Google or email."
    : reset
      ? "We will email you a password reset link."
      : recover
        ? "Set a password with at least eight characters."
        : "Sign in to your research account.";
  $("#auth-submit").textContent = create
    ? "Create account"
    : reset
      ? "Send reset link"
      : recover
        ? "Update password"
        : "Sign in";
  $("#password-label").hidden = reset;
  $("#password").required = !reset;
  $("#email-label").hidden = recover;
  $("#email").required = !recover;
  $("#password").autocomplete =
    create || recover ? "new-password" : "current-password";
  $("#google-login").hidden = reset || recover;
  $(".divider").hidden = reset || recover;
  $("#auth-status").textContent = "";
  $("#auth-question").textContent = create
    ? "Already have an account?"
    : "Don’t have an account?";
  $("#toggle-auth").textContent = create ? "Sign in" : "Create account";
  $("#forgot").hidden = mode !== "login";
  if (!$("#auth-dialog").open) $("#auth-dialog").showModal();
}
$("#sign-in").onclick=()=>session?(location.hash="account"):authModal();
$("#toggle-auth").onclick = () =>
  authModal(authMode === "create" ? "login" : "create");
$("#forgot").onclick = () => authModal("reset");
$("#google-login").onclick = async () => {
  try {
    await authAction("google");
  } catch (e) {
    $("#auth-status").textContent = e.message;
  }
};
$("#auth-form").onsubmit = async (e) => {
  e.preventDefault();
  $("#auth-submit").disabled = true;
  try {
    const result = await authAction(
      authMode,
      $("#email").value,
      $("#password").value,
    );
    $("#password").value = "";
    if (authMode === "reset")
      $("#auth-status").textContent =
        "Check your email for a password reset link.";
    else if (authMode === "create" && !result.session)
      $("#auth-status").textContent =
        "Check your email to confirm your account, then sign in.";
    else {
      $("#auth-dialog").close();
      toast(
        authMode === "recover"
          ? "Password updated."
          : "Signed in successfully.",
      );
    }
  } catch (error) {
    $("#auth-status").textContent = error.message;
  } finally {
    $("#auth-submit").disabled = false;
  }
};
document
  .querySelectorAll("[data-close]")
  .forEach((b) => (b.onclick = () => $("#" + b.dataset.close).close()));
async function exportBundle() {
  if(!active){toast("There is no active dataset to export.");return;}
  const payload = {
    schema: "startype-research-bundle/1",
    ...active,
    period: settings.period,
    epoch: settings.epoch,
    review: getReview(active.id),
  };
  const body = JSON.stringify(payload);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(body),
  );
  const sha = Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  download(
    "startype-research-bundle.json",
    JSON.stringify({ ...payload, sha256: sha }, null, 2),
  );
  toast("Research bundle exported.");
}
function message(text, who = "assistant") {
  const node = document.createElement("div");
  node.className = "message " + who + "-message";
  node.textContent = text;
  $("#chat").append(node);
  node.scrollIntoView({ block: "nearest" });
}
function syncAgentContext() {
  const key = currentProject ? `${currentProject.id}:${active?.id || "none"}` : "workspace";
  const catalog = !!currentProject?.catalogSummary && !active;
  if (key !== agentContextKey) {
    $("#chat").replaceChildren();
    message(active ? `Now inspecting ${active.name}.` : catalog ? "Gaia DR3 shows supplied catalog totals and candidate counts from different selection stages. No source rows or light curves are loaded." : currentProject ? `${currentProject.name} has no selected dataset. Import data to begin the analysis.` : "Ask about this workspace or open a dataset to investigate its signal and evidence.");
    agentContextKey = key;
  }
  $("#ai-target").textContent = active?.name || currentProject?.name || pages[view] || "StarType workspace";
  $("#ai-mode").textContent = active ? endpoint ? "Connected research assistant" : "Local analysis companion" : catalog ? "Catalog guide" : "Workspace guide";
  $("#ai-service-label").textContent = !active ? catalog ? "Catalog guidance · no rows sent" : "Workspace guidance · no dataset sent" : endpoint ? "Live AI · sends analysis summary" : "Local tools · AI service not connected";
  const suggestions = [...document.querySelectorAll(".suggestions button")];
  const options = active
    ? [["Period search", "Show the periodogram"], ["Explain the signal", "Explain this light curve"], ["What could change this verdict?", "What could change this verdict?"]]
    : catalog
      ? [["Explain counts", "Explain the Gaia DR3 counts"], ["Compare scopes", "Can I compare these scopes?"], ["Import data", "How do I import a light curve?"]]
    : currentProject
      ? [["Import data", "How do I import a dataset?"], ["What is a verdict?", "What is a verdict?"], ["Explore Technology", "Explain the technology architecture"]]
      : [["Explore projects", "How do projects work?"], ["Create a project", "How do I create a new project?"], ["Explore Technology", "Explain the technology architecture"]];
  suggestions.forEach((button, index) => {
    button.textContent = options[index][0];
    button.dataset.prompt = options[index][1];
  });
  $("#chat-input").placeholder = active ? "Ask about this star or change the plot…" : "Ask about this workspace…";
}
const endpoint = import.meta.env.VITE_AI_ENDPOINT;
$("#ai-service-label").textContent = endpoint
  ? "Live AI · sends analysis summary"
  : "Local tools · AI service not connected";
$("#ai-mode").textContent = endpoint
  ? "Connected research assistant"
  : "Local analysis companion";
let pendingTool=null
function inspect(mode){
 if(view!=='analysis'){pendingTool={id:active.id,project:currentProject.id,mode};location.hash=projectHref('analysis');return}
 const panel=mode==='evidence'?$('.investigation:has(#save-card)'):$('#comparison')
 if(!panel)return
 if(mode!=='evidence'){
 $('#compare-mode').value=mode;panel.open=true;panel.onchange()
 }else{const field=panel.querySelector('details');if(field)field.open=true}
 if(matchMedia('(max-width: 900px)').matches)$('#close-ai').click()
 panel.scrollIntoView({block:'center'})
}
async function ask(prompt) {
  if (aiBusy) return;
  if (!active) {
    message(prompt,"user");
    if(currentProject?.catalogSummary) {
      const advice=/import|light curve/i.test(prompt)
        ? "Use Import a light curve in Star analysis to add measurements for an individual target. The catalog totals remain supplied summary figures."
        : /scope|compare|percent|rate/i.test(prompt)
          ? "The 1,291,929 membership rows are the full HR23 catalogue, while 21,375 PMS assignments refer to a development subset and 127 EB–PMS candidates to a separate user-supplied pool. They cannot be divided to infer a rate."
          : "This demo shows 1,291,929 catalog membership rows, 21,375 PMS assignments from a development subset, and 127 user-supplied EB–PMS candidates from another selection stage. The candidates are not confirmed stars.";
      message(`${advice} No per-star classification or plot was generated from these totals.`);
      return;
    }
    const route = /technology|science|algorithm|model|architecture/i.test(prompt) ? "#overview" : /new project|create/i.test(prompt) ? "#new" : "#projects";
    const advice = currentProject
      ? /verdict/i.test(prompt)
        ? "Verdict summarizes the selected candidate label. A new project has no verdict until it contains data; imported data remains unclassified until a trained research model runs."
        : /technology|science|algorithm|model|architecture/i.test(prompt)
          ? "Explore Technology for the proposed discovery pipeline and model roles."
          : "Use Import data in this project to add a light curve. Star analysis then shows measurements and exploratory plots."
      : route==="#overview" ? "Explore Technology for the proposed discovery pipeline and model roles." : route==="#new" ? "Create a project, then import a light curve to begin analysis." : "Open a project to inspect datasets, results and evidence. Three light-curve demos use synthetic examples; Gaia DR3 is a separate catalog-summary demo.";
    message(`${advice} No star is selected, so no classification or plot has been generated.`);
    return;
  }
  if(/change.*verdict|next check|what.*missing|compare periods|odd.*even|contamination|nearby sources/i.test(prompt)){
    message(prompt,'user')
    message('Suggested checks · '+guidance(active,settings.period))
    const actions=document.createElement('div');actions.className='tools'
    for(const [mode,label] of [['period','Compare periods'],['cycles','Odd vs even'],['evidence','Inspect evidence'],...(active.hasFlags?[['quality','Quality flags']]:[])]){
      const b=document.createElement('button');b.className='button small';b.textContent=label;b.onclick=()=>inspect(mode);actions.append(b)
    }
    $('#chat').lastElementChild.append(actions);actions.scrollIntoView({block:'nearest'})
    if(/compare periods|odd.*even|contamination|nearby sources/i.test(prompt))inspect(/odd.*even/i.test(prompt)?'cycles':/compare periods/i.test(prompt)?'period':'evidence')
    return
  }
  aiBusy = true;
  const targetId = active.id, targetProject=currentProject?.id;
  const history = Array.from($("#chat").children)
    .slice(-6)
    .map((n) => ({
      role: n.classList.contains("user-message") ? "user" : "assistant",
      content: n.textContent,
    }));
  message(prompt, "user");
  $("#send-ai").disabled = true;
  try {
    const match = prompt.match(
      /\b(?:set(?: the)? period(?: to)?|fold(?: at)?)\s+(\d+(?:\.\d+)?)(?:\s|$)/i,
    );
    if (match) {
      const value = Number(match[1]);
      if (applySettings(value, settings.epoch)) {
        if (view !== "analysis") location.hash = projectHref("analysis");
        message(
          `The trial period is now ${value} days. The phase-folded light curve and residuals use this value. Inspect whether both minima align and compare half- and double-period solutions.`,
        );
      }
      return;
    }
    if (/periodogram|period search/i.test(prompt)) {
      if (view !== "analysis") {
        location.hash = projectHref("analysis");
      } else searchPeriod();
      message(
        "The periodogram searches trial frequencies using the available measurements. Its strongest peak may be a harmonic or alias. Use the strongest-peak button to apply it to the folded plot.",
      );
      return;
    }
    if (endpoint) {
      if (!session)
        throw new Error(
          "Sign in to use the connected AI service. Local plotting commands are available without an account.",
        );
      const context = {
        dataset: active.name,
        source: active.source,
        demonstration: active.demo,
        summary: summarize(active.points),
        period: settings.period,
        epoch: settings.epoch,
        normalization: settings.normalize,
        qualityFilter: settings.quality,
        periodSearchPeak: periodResult?.peak ?? null,
        classification: active.demo
          ? demoEvidence(active).title + "; illustrative scores only"
          : "Unclassified; no research model executed",
      };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + session.access_token,
        },
        body: JSON.stringify({ message: prompt, context, history }),
        signal: AbortSignal.timeout(60000),
      });
      const answer = await response.json();
      if (!response.ok)
        throw new Error(answer.error || "AI service could not answer.");
      if (active?.id !== targetId || currentProject?.id !== targetProject) {
        toast(
          "The previous target’s AI response was discarded after the dataset changed.",
        );
        return;
      }
      message(answer.reply);
      if (
        answer.action?.type === "set_period" &&
        Number.isFinite(answer.action.value)
      )
        applySettings(answer.action.value, settings.epoch);
    } else {
      const summary = summarize(active.points);
      message(
        `This ${active.demo ? "synthetic demonstration" : "uploaded dataset"} contains ${summary.count.toLocaleString()} measurements over ${summary.baseline.toFixed(2)} days. The trial period is ${settings.period.toFixed(4)} days. Compare repeatability of the minima, flagged points and the periodogram. The browser has not executed the trained research classifiers.\n\nI can update the period or open the periodogram locally. Connect the AI endpoint in the deployment configuration for open-ended scientific discussion.`,
      );
    }
  } catch (e) {
    message(e.message);
  } finally {
    aiBusy = false;
    $("#send-ai").disabled = false;
  }
}
$("#chat-form").onsubmit = (e) => {
  e.preventDefault();
  const value = $("#chat-input").value.trim();
  if (!value) return;
  $("#chat-input").value = "";
  ask(value);
};
document
  .querySelectorAll("[data-prompt]")
  .forEach((b) => (b.onclick = () => ask(b.dataset.prompt)));
async function navigate() {
  if(!ready)return;
  const serial=++routeSerial;
  if(uploadBusy){toast("Wait for the upload to finish before switching pages.");history.replaceState(null,"",projectHref(view));return;}
  captureReviewDraft();
  if(reviewTimer){clearTimeout(reviewTimer);reviewTimer=null;await persistProject("Updated review");}
  await saveQueue;
  if(serial!==routeSerial)return;
  const key=location.hash.slice(1), match=key.match(/^project\/([^/]+)\/([^/]+)$/);
  if(key.startsWith("join=")){collab.acceptLink(key.slice(5));return;}
  if(match){
    const id=decodeURIComponent(match[1]);
    if(currentProject?.id!==id){
      if(saveFailure&&!confirm("This project could not be saved. Leave and discard the draft? Use History to export it first.")){history.replaceState(null,"",projectHref(view));return;}
      saveFailure=false;
      if(collab.active&&!collab.disconnect()){history.replaceState(null,"",projectHref(view));return;}
      if(id.startsWith("cloud-")){
        if(!session){toast("Sign in to open this shared project.");authModal();return;}
        try{await collab.openProject(id.slice(6));}catch(e){toast(e.message);location.hash="projects";return;}
      }else{
        const project=await projectStore("get",id);
        if(serial!==routeSerial)return;
        if(!project){toast("Project not found on this device.");location.hash="projects";return;}
        currentProject=project;applyDocument(project.snapshot);
      }
    }
    view=sections[match[2]]?match[2]:"analysis";
    if(view==="history"&&collab.active)await loadCloudHistory();
  }else{
    if(saveFailure&&!confirm("This project could not be saved. Leave and discard the draft? Use History to export it first.")){history.replaceState(null,"",projectHref(view));return;}
    saveFailure=false;
    if(collab.active&&!collab.disconnect()){history.replaceState(null,"",projectHref(view));return;}
    currentProject=null;collection=[];active=null;projectReviews={};reviewDraft=null;projectTrash=[];searchJob++;
    view=["home","projects","new","overview","account"].includes(key)?key:"home";
    if(view==="projects"){
      library=await projectStore("getAll");cloudError="";cloudProjects=[];
      if(session)try{cloudProjects=await collab.list();}catch(e){cloudError=e.message;}
    }
  }
  if(serial!==routeSerial)return;
  render();window.scrollTo({top:0,behavior:"instant"});
}
function applyDocument(snapshot){
  const selected=active?.id;
  const doc=validateSnapshot(snapshot);
  if(doc.catalogSummary)currentProject.catalogSummary=doc.catalogSummary;
  else if(currentProject.kind==='cloud')delete currentProject.catalogSummary;
  $("#main").replaceChildren();reviewDraft=null;
  collection=doc.datasets;projectReviews=doc.reviews;projectTrash=doc.trash;
  choose(collection.some(d=>d.id===selected)?selected:collection[0]?.id);
}
function captureDocument(){captureReviewDraft();return encodeSnapshot(collection,projectReviews,projectTrash,currentProject?.catalogSummary);}
function persistProject(label){
  if(!currentProject||collab.readOnly)return Promise.resolve();
  if(collab.active){collab.markDirty();return Promise.resolve();}
  let snapshot;
  try{snapshot=captureDocument();}catch(e){toast(e.message);return Promise.reject(e);}
  const id=currentProject.id;
  localSaving++;
  const task=saveQueue.then(async()=>{
    if(currentProject?.id!==id)return;
    const next=reviseProject(currentProject,snapshot,label);
    await projectStore("save",next);currentProject=next;saveFailure=false;
    const status=$("#local-save-status");if(status)status.textContent="Saved on this device · revision "+next.revision;
  }).catch(e=>{saveFailure=true;const status=$("#local-save-status");if(status)status.textContent="Not saved · export a draft from History";toast("Save failed: "+e.message);throw e;}).finally(()=>localSaving--);
  saveQueue=task.catch(()=>{});return task;
}
async function loadCloudHistory(){
  try{cloudHistory=await collab.history();}catch(e){cloudHistory=[];toast("History unavailable. Apply the latest collaboration database setup. "+e.message);}
}
function bindProjectViews(){
 setupScience();
 setupProjectFilter();
 document.querySelectorAll('[data-unarchive-project]').forEach(b=>b.onclick=async()=>{try{const p=await projectStore('get',b.dataset.unarchiveProject);const next=reviseProject(p,p.snapshot,'Restored project');next.archived=false;await projectStore('save',next);await navigate();}catch(e){toast(e.message);}});

 document.querySelectorAll('[data-rename-project]').forEach(b=>b.onclick=async()=>{const p=await projectStore('get',b.dataset.renameProject);const name=prompt('Project name',p.name);if(!name?.trim())return;const next=reviseProject(p,p.snapshot,'Renamed project');next.name=name.trim().slice(0,100);await projectStore('save',next);await navigate();});
 document.querySelectorAll('[data-remove-project]').forEach(b=>b.onclick=async()=>{if(!confirm('Archive this project? Its data remains on this device.'))return;const p=await projectStore('get',b.dataset.removeProject);const next=reviseProject(p,p.snapshot,'Archived project');next.archived=true;await projectStore('save',next);await navigate();});

  $("#create-local-project")?.addEventListener("submit",async e=>{
    e.preventDefault();const button=e.target.querySelector("button[type=submit]");button.disabled=true;
    try{const project=newProject(e.target.elements.projectName.value);await projectStore("add",project);location.hash=projectHref("upload",project.id);}catch(err){toast(err.message);button.disabled=false;}
  });
  document.querySelectorAll("[data-restore-dataset]").forEach(b=>b.onclick=async()=>{
    if(collab.readOnly)return;const item=projectTrash.find(t=>t.dataset.id===b.dataset.restoreDataset);
    collection.push(item.dataset);projectReviews[item.dataset.id]=item.review;projectTrash=projectTrash.filter(t=>t!==item);
    if(!active)choose(item.dataset.id);await persistProject("Restored dataset from trash");render();
  });
  document.querySelectorAll("[data-purge-dataset]").forEach(b=>b.onclick=async()=>{
    if(collab.readOnly||!confirm("Remove this dataset from the current project trash? Earlier retained revisions can still contain a copy."))return;
    projectTrash=projectTrash.filter(t=>t.dataset.id!==b.dataset.purgeDataset);await persistProject("Removed dataset from trash");render();
  });
  document.querySelectorAll("[data-restore-revision]").forEach(b=>b.onclick=async()=>{
    if(collab.readOnly||!confirm("Restore this revision as a new revision? Current unsaved changes will be replaced."))return;
    const revision=(collab.active?cloudHistory:currentProject.history).find(h=>h.revision===Number(b.dataset.restoreRevision));
    applyDocument(revision.snapshot);await persistProject("Restored revision "+revision.revision);
    if(collab.active){await collab.save();await loadCloudHistory();}render();
  });
  $("#account-signin")?.addEventListener("click",()=>authModal());
  $("#account-logout")?.addEventListener("click",async()=>{
    const shared=collab.active;if(shared&&!collab.disconnect())return;
    const {error}=await auth.auth.signOut();if(error)toast(error.message);else {toast("Signed out.");if(shared)location.hash="projects";else render();}
  });
  $("#account-settings")?.addEventListener("submit",async e=>{
    e.preventDefault();const name=e.target.elements.displayName.value.trim();
    if(session){const {error}=await auth.auth.updateUser({data:{display_name:name}});if(error){toast(error.message);return;}}
    if(save("display-name",name))toast("Account settings saved.");else toast("Browser storage is unavailable.");
  });
  $("#download-project")?.addEventListener("click",exportProject);
}
function exportProject(){download("startype-project-draft.json",JSON.stringify(captureDocument(),null,2));toast("Project draft downloaded.");}
function getReview(id) {
  if (reviewDraft?.id === id) return reviewDraft.value;
  return projectReviews[id] || {status:"Pending",text:""};
}

function captureReviewDraft() {
  if (!$("#review-text") || collab.readOnly || view !== "results") return;
  const value = {
    status: $("#review-status").value,
    text: $("#review-text").value,
  };
  projectReviews[active.id] = { ...projectReviews[active.id], ...value };
}
const collab = createCollaboration(auth, {
  toast,
  signIn: () => authModal(),
  exportBundle,
  projectName:()=>currentProject?.name||"Research project",
  exportProject,
  capture:()=>{
 const snapshot=captureDocument()
 for(const d of [...snapshot.datasets,...snapshot.trash.map(t=>t.dataset)]){
 delete d.decisions
 if(d.assignment?.who==='Me')delete d.assignment
 }
 return snapshot
 },
  apply(snapshot){
    currentProject={...collab.info,id:"cloud-"+collab.info.id,kind:"cloud"};
    applyDocument(snapshot);
    if(!sections[view])view="analysis";
    history.replaceState(null,"",projectHref(view));render();
  },
  reset(){currentProject=null;location.hash="projects";},
});
$("#share").onclick = () => collab.open();
window.addEventListener("beforeunload",e=>{if(reviewTimer||localSaving||saveFailure){e.preventDefault();e.returnValue="";}});
window.addEventListener("hashchange", ()=>navigate().catch(e=>toast(e.message)));
(async () => {
  try {
    library=await initializeProjects();
  }catch(e){toast("Project storage unavailable: "+e.message);}
  if (auth) {
    const { data, error } = await auth.auth.getSession();
    if (error) toast(error.message);
    session = data.session;
    updateAccount();
    auth.auth.onAuthStateChange((event, next) => {
      session = next;
      updateAccount();
      if(ready&&["projects","account"].includes(view))navigate();
      if (event === "PASSWORD_RECOVERY") authModal("recover");
    });
  }
  ready=true;await navigate();
})().catch(e=>toast(e.message));
function updateAccount() {
  collab.setUser(session?.user || null);
  $("#sign-in").textContent = session ? "Account" : "Sign in";
  $("#sign-in").title = session?.user?.email || "Sign in to StarType";
}

const galaxy=document.createElement("div");galaxy.className="galaxy-background";galaxy.setAttribute("aria-hidden","true");document.body.prepend(galaxy);window.addEventListener("pointermove",e=>{galaxy.style.setProperty("--gx",e.clientX+"px");galaxy.style.setProperty("--gy",e.clientY+"px");},{passive:true});
