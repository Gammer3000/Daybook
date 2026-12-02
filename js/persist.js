/* Daybook: Saving and loading (IndexedDB + localStorage).
   Plain script (not a module): all js/*.js files share one scope and load in the order listed in index.html. */
'use strict';

/* ================= persistence: IndexedDB (primary) + localStorage mirror ================= */
var idb=null,idbReady=false,saveT=null,storagePersisted=null,storageError='';
function openIDB(){return new Promise(function(res,rej){try{var r=indexedDB.open('daybook',1);r.onupgradeneeded=function(){r.result.createObjectStore('kv')};r.onsuccess=function(){res(r.result)};r.onerror=function(){rej(r.error)}}catch(e){rej(e)}})}
function idbGet(k){return new Promise(function(res,rej){var q=idb.transaction('kv','readonly').objectStore('kv').get(k);q.onsuccess=function(){res(q.result)};q.onerror=function(){rej(q.error)}})}
function idbPut(k,v){return new Promise(function(res,rej){var tx=idb.transaction('kv','readwrite');tx.objectStore('kv').put(v,k);tx.oncomplete=function(){res()};tx.onerror=function(){rej(tx.error)};tx.onabort=function(){rej(tx.error)}})}
function saveIDB(){if(!idb||!idbReady)return Promise.resolve();return idbPut('state',JSON.parse(JSON.stringify(state))).then(function(){storageError=''}).catch(function(e){storageError='Couldn’t save to this iPhone’s storage. Export a backup to be safe.'})}
function saveLocal(){
  state.savedAt=Date.now();
  try{localStorage.setItem(KEY,JSON.stringify(state))}catch(e){}
  clearTimeout(saveT);saveT=setTimeout(saveIDB,200);
}
function persist(){saveLocal();pushSyncSoon()}
function initStorage(){
  if(navigator.storage&&navigator.storage.persist){navigator.storage.persist().then(function(ok){storagePersisted=ok}).catch(function(){})}
  if(!('indexedDB' in window))return Promise.resolve();
  return openIDB().then(function(db){idb=db;return idbGet('state')}).then(function(saved){
    idbReady=true;
    // IndexedDB wins unless this page started from a newer localStorage copy.
    // A freshly seeded start (bootSavedAt 0) never overwrites saved data.
    if(valid(saved)&&(saved.savedAt||0)>=bootSavedAt){state=saved;migrate();lastDay=null;ensureDay();saveLocal();lookSig='';renderAll()}
    else return saveIDB();
  }).catch(function(){idbReady=false;storageError='This browser blocked storage. Daybook is using a smaller backup store.'});
}
window.addEventListener('pagehide',function(){clearTimeout(saveT);saveIDB()});
document.addEventListener('visibilitychange',function(){
  if(document.hidden){clearTimeout(saveT);saveIDB();return}
  ensureDay();lookSig='';renderAll();pushSyncSoon();
});

