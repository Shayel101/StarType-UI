const icons=[
 '<path d="M5 5h14v14H5Z M9 5v14M5 10h14M5 14h14"/>',
 '<path d="M3 16h3l3-9 4 14 4-12 2 7h2"/>',
 '<circle cx="6" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="12" cy="18" r="2"/><path d="m8 7 3 9m5-9-3 9M8 6h8"/>',
 '<path d="M6 3h12v18H6ZM9 8h6M9 12h6m-6 4 2 2 4-4"/>'
];
export function discoverWorkflow(){return `<section class="discover-workflow" aria-labelledby="workflow-title"><div class="workflow-heading"><div><div class="eyebrow">ONE CONNECTED WORKSPACE</div><h2 id="workflow-title">Observation to interpretation.</h2></div><p>Keep each measurement, question and decision<br>connected to the star you are studying.</p></div><ol class="workflow-track">${[
 ['Bring your observations','Create a project and import light curves from CSV, FITS or an archive.','Time + flux','Source preserved'],
 ['Explore the signal','Compare light curves, fold trial periods and inspect repeatability.','Period + phase','Patterns investigated'],
 ['Examine the evidence','Use diagnostics and Astropedia to question the interpretation in context.','Signal + context','Uncertainty retained'],
 ['Review together','Record your assessment and share the project for collaborative analysis.','Decision + reasoning','Review traceable']
 ].map(([title,body,input,output],i)=>`<li><div class="workflow-node"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[i]}</svg><span>0${i+1}</span></div><div class="workflow-card"><small>${input}</small><h3>${title}</h3><p>${body}</p><span class="workflow-output"><i></i>${output}</span></div>${i<3?'<span class="workflow-arrow" aria-hidden="true">→</span>':''}</li>`).join('')}</ol><div class="workflow-bottom"><span>↶ Revisit the data whenever new evidence changes the interpretation.</span><a class="text-link" href="#overview">Explore the technology →</a></div></section>`;}
