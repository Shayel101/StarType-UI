let selected='all';
export const matchesProjectFilter=(filter,group)=>filter==='all'?group==='local':filter===group;
export function setupProjectFilter(){
 const root=document.querySelector('.project-filter');if(!root)return;
 const toggle=root.querySelector('button'),menu=root.querySelector('[role=menu]'),items=[...menu.querySelectorAll('button')];
 const labels={all:'All projects',owned:'My shared projects',invited:'Shared with me'};
 const open=()=>{menu.hidden=false;toggle.setAttribute('aria-expanded','true');};
 const close=()=>{menu.hidden=true;toggle.setAttribute('aria-expanded','false');};
 const apply=()=>{
  document.querySelectorAll('[data-project-group]').forEach(el=>el.hidden=!matchesProjectFilter(selected,el.dataset.projectGroup));
  items.forEach(b=>b.setAttribute('aria-checked',String(b.dataset.projectFilter===selected)));
  document.querySelector('#project-filter-status').textContent=labels[selected];
  toggle.title='Project view: '+labels[selected];toggle.setAttribute('aria-label','Filter projects: '+labels[selected]);
 };
 root.onpointerenter=e=>{if(e.pointerType==='mouse')open();};
 root.onpointerleave=()=>{if(!root.contains(document.activeElement))close();};
 toggle.onclick=()=>menu.hidden?open():close();
 root.onfocusout=()=>queueMicrotask(()=>{if(!root.contains(document.activeElement))close();});
 root.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();close();toggle.focus();}
  if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
   e.preventDefault();open();const index=items.indexOf(document.activeElement);
   const next=e.key==='Home'?0:e.key==='End'?items.length-1:(index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
   items[next].focus();
  }
 };
 items.forEach(b=>b.onclick=()=>{selected=b.dataset.projectFilter;apply();close();toggle.focus();});
 apply();
}
