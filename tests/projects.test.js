import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {newProject,reviseProject,initializeProjects} from '../src/project-library.js';
import {projectStore} from '../src/storage.js';
import {demoCollection} from '../src/science.js';
import {encodeSnapshot} from '../src/project-state.js';
import {projectDashboard,sidebarView} from '../src/project-views.js';
import {GAIA_PROJECT_ID} from '../src/catalog-demo.js';
test('project revisions isolate data and reject stale writes',async()=>{
 const a=newProject('A',[demoCollection()[0]]),b=newProject('B',[demoCollection()[1]]);
 await projectStore('add',a);await projectStore('add',b);
 const next=reviseProject(a,encodeSnapshot([],{},[{dataset:a.snapshot.datasets[0],review:{text:'Evidence'},deletedAt:new Date().toISOString()}]),'Trash');
 await projectStore('save',next);
 assert.equal((await projectStore('get',a.id)).snapshot.trash.length,1);
 assert.equal((await projectStore('get',b.id)).snapshot.datasets.length,1);
 await assert.rejects(projectStore('save',reviseProject(a,a.snapshot,'stale')),/another tab/);
 const restored=reviseProject(next,a.snapshot,'Restore');await projectStore('save',restored);
 assert.equal(restored.snapshot.datasets.length,1);
});
test('navigation has one history entry point and no sidebar import duplication',()=>{
 const p=newProject('Test');const sidebar=sidebarView(p,'analysis',0,0);
 assert.ok(!sidebar.includes('Upload data'));assert.ok(!sidebar.includes('Import data'));assert.ok(!sidebar.includes('>History'));
 const dashboard=projectDashboard([p],[],null);
 assert.ok(dashboard.includes('Create a new project'));assert.ok(dashboard.includes('Shared with me'));
 assert.ok(dashboard.includes('data-rename-project'));assert.ok(dashboard.includes('data-remove-project'));
});
test('archive and rename retain datasets and allow recovery',async()=>{
 const p=newProject('Original',[demoCollection()[0]]);await projectStore('add',p);
 const next=reviseProject(p,p.snapshot,'Renamed');next.name='Revised';next.archived=true;await projectStore('save',next);
 const stored=await projectStore('get',p.id);assert.equal(stored.name,'Revised');assert.equal(stored.snapshot.datasets.length,1);
 const restore=reviseProject(stored,stored.snapshot,'Unarchived');restore.archived=false;await projectStore('save',restore);
 assert.equal((await projectStore('get',p.id)).archived,false);
});

test('shared categories stay hidden until selected',()=>{const html=projectDashboard([],[],null);assert.ok(html.includes('data-project-group="owned" hidden'));assert.ok(html.includes('data-project-group="invited" hidden'));});

test('project category filter shows exactly the requested groups',async()=>{
 const {matchesProjectFilter}=await import('../src/project-filter.js');
 assert.equal(matchesProjectFilter('all','local'),true);
 for(const group of ['owned','invited'])assert.equal(matchesProjectFilter('all',group),false);
 assert.equal(matchesProjectFilter('owned','owned'),true);
 assert.equal(matchesProjectFilter('owned','invited'),false);
 assert.equal(matchesProjectFilter('invited','local'),false);
 assert.equal(matchesProjectFilter('invited','invited'),true);
 const html=projectDashboard([],[],null);
 assert.ok(html.includes('aria-controls="project-filter-menu"'));
 assert.equal((html.match(/data-project-filter=/g)||[]).length,3);
});

test('demo projects demonstrate the requested sharing categories without cloud ownership changes',async()=>{
 const {projectCategory}=await import('../src/project-views.js');
 const demos=demoCollection().map(d=>newProject(d.demoType,[d],'demo',d.id));
 assert.equal(projectCategory(demos.find(p=>p.id==='demo-eb-pms')),'owned');
 assert.equal(projectCategory(demos.find(p=>p.id==='demo-pms')),'invited');
 assert.equal(projectCategory(demos.find(p=>p.id==='demo-eb')),'local');
 const html=projectDashboard(demos,[],null);
 const owned=html.split('data-project-group="owned" hidden>')[1].split('</section>')[0];
 const invited=html.split('data-project-group="invited" hidden>')[1].split('</section>')[0];
 assert.ok(owned.includes('#project/demo-eb-pms/analysis'));
 assert.ok(invited.includes('#project/demo-pms/analysis'));
 assert.ok(owned.includes('project-category-icon owned'));
 assert.ok(invited.includes('project-category-icon invited'));
 assert.ok(!html.includes('class="card-arrow"'));
 assert.ok(owned.includes('DEMO PROJECT'));
});

test('Gaia DR3 catalog demo appears in Your projects without fabricated light curves',async()=>{
 const projects=await initializeProjects();
 const gaia=projects.find(p=>p.id===GAIA_PROJECT_ID);
 assert.equal(gaia.name,'Gaia DR3');
 assert.equal(gaia.kind,'catalog-demo');
 assert.equal(gaia.snapshot.datasets.length,0);
 assert.deepEqual(gaia.catalogSummary,{sampleRows:1291929,pmsCandidates:21375,ebPmsCandidates:127});
 assert.deepEqual(gaia.snapshot.catalogSummary,gaia.catalogSummary);
 const html=projectDashboard(projects,[],null);
 const personal=html.split('<h2>Your projects</h2>')[1].split('data-project-group="owned"')[0];
 assert.ok(personal.includes('#project/catalog-gaia-dr3/analysis'));
 assert.ok(personal.includes('Catalog summary demo'));
 assert.ok(!html.split('class="demo-project-grid"')[1].split('</div></section>')[0].includes('catalog-gaia-dr3'));
});
