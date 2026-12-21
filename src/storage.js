const open = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open("startype", 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("datasets")) request.result.createObjectStore("datasets", { keyPath: "id" });
      if (!request.result.objectStoreNames.contains("projects")) request.result.createObjectStore("projects", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
export async function datasets(action, value) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(
        "datasets",
        action === "getAll" ? "readonly" : "readwrite",
      );
      let result;
      if (action === "putMany") {
        for (const dataset of value) tx.objectStore("datasets").put(dataset);
      } else {
        const req = tx
          .objectStore("datasets")
          [action](...(value === undefined ? [] : [value]));
        req.onsuccess = () => (result = req.result);
      }
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function projectStore(action, value) {
  const db=await open();
  try {return await new Promise((resolve,reject)=>{
    const tx=db.transaction('projects',action==='getAll'||action==='get'?'readonly':'readwrite');
    const store=tx.objectStore('projects');let result;
    if(action==='save') {
      const req=store.get(value.id);
      req.onsuccess=()=>{
        const current=req.result;
        if(!current || current.revision!==value.revision-1) {tx.abort();return;}
        store.put(value);result=value;
      };
    } else {const req=store[action](...(value===undefined?[]:[value]));req.onsuccess=()=>result=req.result;}
    tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(new Error('This project changed in another tab, or storage is unavailable. Export your draft and reopen the project.'));
  });} finally {db.close();}
}
export function saved(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
