import { demoCollection } from './science.js';
import { GAIA_PROJECT_ID, GAIA_CATALOGUE } from './catalog-demo.js';
import { projectStore, datasets, saved } from './storage.js';
import { encodeSnapshot } from './project-state.js';
export function newProject(name, data=[], kind='local', id='local-'+crypto.randomUUID(), reviews={}) {
  const at=new Date().toISOString(),snapshot=encodeSnapshot(data,reviews);
  return {id,name:name.trim().slice(0,100)||'Untitled project',kind,created:at,updated:at,revision:1,snapshot,history:[{revision:1,at,label:'Project created',snapshot:structuredClone(snapshot)}]};
}
export function reviseProject(project,snapshot,label) {
  const at=new Date().toISOString(),revision=project.revision+1;
  return {...project,revision,updated:at,snapshot,history:[{revision,at,label,snapshot:structuredClone(snapshot)},...(project.history||[])].slice(0,20)};
}
export async function initializeProjects() {
  let projects=await projectStore('getAll');
  for(const demo of demoCollection()) if(!projects.some(p=>p.id===demo.id)) {
    const project=newProject(demo.demoType+' research demo',[demo],'demo',demo.id);
    await projectStore('put',project);projects.push(project);
  }
  if(!projects.some(p=>p.id===GAIA_PROJECT_ID)) {
    const project={...newProject('Gaia DR3',[],'catalog-demo',GAIA_PROJECT_ID),catalogSummary:{...GAIA_CATALOGUE}};
    project.snapshot=encodeSnapshot([],{},[],project.catalogSummary);
    project.history[0].snapshot=structuredClone(project.snapshot);
    await projectStore('put',project);projects.push(project);
  }
  const legacy=await datasets('getAll');
  // Preserve every legacy dataset without exceeding a project's size limit.
  const migrated=new Set(projects.flatMap(p=>p.migratedDatasetIds||((p.id==='imported-workspace')?p.snapshot.datasets.map(d=>d.id):[])));
  const pending=legacy.filter(d=>!migrated.has(d.id));
  let batch=[];
  const commit=async()=>{
    if(!batch.length)return;
    const id='imported-'+crypto.randomUUID();
    const project=newProject('Imported workspace',batch,'local',id,Object.fromEntries(batch.map(d=>[d.id,saved('review:'+d.id,{status:'Pending',text:''})])));
    project.migratedDatasetIds=batch.map(d=>d.id);
    await projectStore('add',project);projects.push(project);batch=[];
  };
  for(const dataset of pending){
    try{encodeSnapshot([...batch,dataset],{});}catch{await commit();encodeSnapshot([dataset],{});}
    batch.push(dataset);
  }
  await commit();
  return projects;
}
