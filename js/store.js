/* Daybook: storage (schema v3).
   Plain script (not a module): all js/*.js files share one scope and load in the order listed in index.html.

   Where data lives
   - IndexedDB "daybook3" (source of truth): records, days, meta, backups, files. Schema in CHANGELOG.md / tests/README.md.
   - localStorage "daybook-pwa-v1": fast-start copy of the app state, written only once storage is settled.
   - IndexedDB "daybook" (the 1.0–1.1.2 store): read once to migrate, then never written again (kept as the original).

   Modes
   - pending: start-up; nothing is written anywhere until the mode is decided.
   - v3: normal operation.
   - legacy: the migration failed verification; Daybook saves exactly like 1.1.2 (minus history pruning) and retries next launch.
*/
'use strict';

/* Forward compatibility (1.2.1): records of a type this version doesn't know (e.g. a newer version's dashboard layouts)
   are left exactly as they are — never rebuilt, never marked deleted. Top-level keys reserved for newer versions are
   never copied into meta.top either, so a rollback can't create stale duplicates. */
var RESERVED_KEYS=['layouts','countdowns','goals','milestones','events','projects','journal','focus','trackers'];
var DB3='daybook3',SCHEMA=3,FALLBACK_KEY='daybook-fallback',APP_SCHEMA_KEYS=['habits','tasks','notes','folders','reminders','log','settings','layouts','countdowns'];
var COLL=[['habit','habits'],['task','tasks'],['note','notes'],['reminder','reminders'],['layout','layouts'],['countdown','countdowns']];
var PARENT={task:{field:'category',ptype:'list'},note:{field:'folder',ptype:'folder'}};
var store={mode:'pending',db:null,last:Object.create(null),lastDays:Object.create(null),lastMeta:Object.create(null),
  nameIds:{folder:Object.create(null),list:Object.create(null)},dirty:false,writing:null,again:false,report:null};
var idb=null,idbReady=false,saveT=null,storagePersisted=null,storageError='';

/* ---------- tiny IndexedDB helpers ---------- */
function reqP(r){return new Promise(function(res,rej){r.onsuccess=function(){res(r.result)};r.onerror=function(){rej(r.error)}})}
function txDone(tx){return new Promise(function(res,rej){tx.oncomplete=function(){res()};tx.onerror=function(){rej(tx.error||new Error('transaction error'))};tx.onabort=function(){rej(tx.error||new Error('transaction aborted'))}})}
function openDB3(){
  return new Promise(function(res,rej){
    var r;try{r=indexedDB.open(DB3,1)}catch(e){rej(e);return}
    r.onupgradeneeded=function(){var db=r.result;
      var rs=db.createObjectStore('records',{keyPath:'id'});rs.createIndex('type','type');rs.createIndex('parentId','parentId');rs.createIndex('deletedAt','deletedAt');rs.createIndex('savedAt','savedAt');
      db.createObjectStore('days',{keyPath:'date'});
      db.createObjectStore('meta',{keyPath:'key'});
      db.createObjectStore('backups',{keyPath:'id'}).createIndex('created','created');
      db.createObjectStore('files',{keyPath:'id'});
    };
    r.onsuccess=function(){var db=r.result;db.onversionchange=function(){db.close()};res(db)};
    r.onerror=function(){rej(r.error)};r.onblocked=function(){rej(new Error('blocked'))};
  });
}
function openOld(){return new Promise(function(res,rej){var r;try{r=indexedDB.open('daybook',1)}catch(e){rej(e);return}
  r.onupgradeneeded=function(){r.result.createObjectStore('kv')};r.onsuccess=function(){res(r.result)};r.onerror=function(){rej(r.error)}})}
function getAll(db,name){return reqP(db.transaction(name,'readonly').objectStore(name).getAll())}

/* ---------- canonical JSON (key order ignored) for comparisons ---------- */
function canon(x){
  if(x===null||typeof x!=='object')return JSON.stringify(x===undefined?null:x);
  if(Array.isArray(x))return '['+x.map(function(v){return v===undefined?'null':canon(v)}).join(',')+']';
  return '{'+Object.keys(x).filter(function(k){return x[k]!==undefined}).sort().map(function(k){return JSON.stringify(k)+':'+canon(x[k])}).join(',')+'}';
}
function clone(x){return JSON.parse(JSON.stringify(x))}
function migrateCopy(st){var keep=state;state=st;try{migrate()}finally{state=keep}return st}

/* ---------- state  <->  records ---------- */
function nameKey(v){return JSON.stringify(v)}
function buildAll(st,ids){
  ids=ids||store.nameIds;
  var recs=[],seenIds=Object.create(null),parents={folder:[],list:[]},pidx={folder:Object.create(null),list:Object.create(null)};
  function parentFor(ptype,name,hidden){
    var k=nameKey(name),p=pidx[ptype][k];
    if(p){if(!hidden)p.data.hidden=false;return p.id}
    var id=ids[ptype][k]||(ids[ptype][k]=ptype+':'+uid()+uid());
    p={id:id,type:ptype,order:100000+parents[ptype].length,parentId:null,deletedAt:null,links:[],data:{name:name}};
    if(ptype==='folder')p.data.hidden=!!hidden;
    pidx[ptype][k]=p;parents[ptype].push(p);return id;
  }
  (st.folders||[]).forEach(function(name,i){
    var k=nameKey(name);
    if(pidx.folder[k]){ // duplicate folder entry (unusual): keep it as its own record so the list round-trips exactly
      var id=ids.folder[k+'#'+i]||(ids.folder[k+'#'+i]='folder:'+uid()+uid());
      parents.folder.push({id:id,type:'folder',order:i,parentId:null,deletedAt:null,links:[],data:{name:name,hidden:false,duplicate:true}});
    }else{parentFor('folder',name,false);pidx.folder[k].order=i}
  });
  COLL.forEach(function(c){
    var type=c[0],arr=st[c[1]]||[],par=PARENT[type],seen=Object.create(null);
    arr.forEach(function(item,i){
      var data=(item&&typeof item==='object'&&!Array.isArray(item))?Object.assign({},item):{__value:item};
      var base=type+':'+(data.id===undefined||data.id===null?'@'+i:String(data.id)),id=base;
      seen[base]=(seen[base]||0)+1;if(seen[base]>1)id=base+'#'+seen[base];
      var parentId=null;
      if(par&&typeof data[par.field]==='string'){parentId=parentFor(par.ptype,data[par.field],true);delete data[par.field]}
      recs.push({id:id,type:type,order:i,parentId:parentId,deletedAt:null,links:[],data:data});seenIds[id]=1;
    });
  });
  recs=parents.folder.concat(parents.list,recs);
  var days=Object.create(null);Object.keys(st.log||{}).forEach(function(d){days[d]={date:d,data:st.log[d]}});
  var top={};Object.keys(st).forEach(function(k){if(APP_SCHEMA_KEYS.indexOf(k)<0&&RESERVED_KEYS.indexOf(k)<0)top[k]=st[k]});
  return {recs:recs,days:days,meta:{settings:st.settings,top:top}};
}
function fromRecords(recs,days,meta){
  var st={},live=recs.filter(function(r){return !r.deletedAt}),byId=Object.create(null);
  live.forEach(function(r){byId[r.id]=r});
  function sorted(t){return live.filter(function(r){return r.type===t}).sort(function(a,b){return a.order-b.order})}
  st.folders=sorted('folder').filter(function(r){return !r.data.hidden}).map(function(r){return r.data.name});
  COLL.forEach(function(c){
    var par=PARENT[c[0]];
    st[c[1]]=sorted(c[0]).map(function(r){
      if('__value' in r.data&&Object.keys(r.data).length===1)return r.data.__value;
      var it=Object.assign({},r.data);
      if(par&&r.parentId){var p=byId[r.parentId];it[par.field]=p?p.data.name:undefined}
      return it;
    });
  });
  st.log={};days.forEach(function(d){st.log[d.date]=d.data});
  var top=(meta.top||{});Object.keys(top).forEach(function(k){if(APP_SCHEMA_KEYS.indexOf(k)<0&&RESERVED_KEYS.indexOf(k)<0)st[k]=top[k]});
  st.settings=meta.settings;
  return st;
}

/* ---------- validation: block only structurally broken records; flag the rest (never drop your data) ---------- */
var TYPES={habit:1,task:1,note:1,reminder:1,folder:1,list:1,layout:1,countdown:1};
var REQUIRED={habit:['id','name'],task:['id','title'],note:['id'],reminder:['id','time'],folder:['name'],list:['name'],layout:['id','name','widgets'],countdown:['id','title','date']};
function checkRecord(r,warn){
  if(!r||typeof r.id!=='string'||!r.id)return 'record without an id';
  if(!TYPES[r.type])return 'unknown type '+r.type;
  if(typeof r.order!=='number'||!isFinite(r.order))return 'bad order on '+r.id;
  if(!r.data||typeof r.data!=='object'||Array.isArray(r.data))return 'data missing on '+r.id;
  if(warn)(REQUIRED[r.type]||[]).forEach(function(f){if(!('__value' in r.data)&&r.data[f]===undefined)warn.push(r.id+' has no '+f)});
  return '';
}
function checkLinks(recs,warn){ // every parentId must point at a live record of the right type
  var live=Object.create(null);recs.forEach(function(r){if(!r.deletedAt)live[r.id]=r});
  return recs.filter(function(r){
    if(r.deletedAt||!r.parentId||!PARENT[r.type])return false; // only types this version knows
    var p=live[r.parentId],want=PARENT[r.type]&&PARENT[r.type].ptype;
    return !p||p.type!==want;
  });
}

/* ---------- writing (one transaction, only what changed) ---------- */
function recKey(r){return canon({t:r.type,o:r.order,p:r.parentId,d:r.deletedAt,l:r.links,data:r.data})}
function writeDiff(db,built,full){
  var now=Date.now(),puts=[],dayPuts=[],dayDels=[],metaPuts=[],errors=[],seen=Object.create(null);
  built.recs.forEach(function(r){
    var bad=checkRecord(r);if(bad){errors.push(bad);return}
    seen[r.id]=1;var k=recKey(r);
    if(full||store.last[r.id]!==k){r.savedAt=now;puts.push([r,k])}
  });
  if(!full)Object.keys(store.last).forEach(function(id){
    if(!seen[id]){var old=store.lastRec[id];if(old){var t=Object.assign({},old,{deletedAt:now,savedAt:now});puts.push([t,null])}}
  });
  Object.keys(built.days).forEach(function(d){var k=canon(built.days[d].data);if(full||store.lastDays[d]!==k)dayPuts.push([built.days[d],k])});
  if(!full)Object.keys(store.lastDays).forEach(function(d){if(!(d in built.days))dayDels.push(d)});
  ['settings','top'].forEach(function(m){var k=canon(built.meta[m]);if(full||store.lastMeta[m]!==k)metaPuts.push([m,built.meta[m],k])});
  if(errors.length){storageError='Some changes could not be saved. Export a backup to be safe.';logMeta('errors',errors)}
  if(!puts.length&&!dayPuts.length&&!dayDels.length&&!metaPuts.length)return Promise.resolve(false);
  var tx=db.transaction(['records','days','meta'],'readwrite'),R=tx.objectStore('records'),D=tx.objectStore('days'),M=tx.objectStore('meta');
  puts.forEach(function(p){R.put(p[0])});
  dayPuts.forEach(function(p){D.put(p[0])});dayDels.forEach(function(d){D.delete(d)});
  metaPuts.forEach(function(p){M.put({key:p[0],value:p[1]})});
  M.put({key:'savedAt',value:(state&&state.savedAt)||now});
  return txDone(tx).then(function(){
    puts.forEach(function(p){var r=p[0];if(r.deletedAt){delete store.last[r.id];delete store.lastRec[r.id]}else{store.last[r.id]=p[1];store.lastRec[r.id]=r}});
    dayPuts.forEach(function(p){store.lastDays[p[0].date]=p[1]});dayDels.forEach(function(d){delete store.lastDays[d]});
    metaPuts.forEach(function(p){store.lastMeta[p[0]]=p[2]});
    if(!errors.length)storageError='';
    return true;
  });
}
store.lastRec=Object.create(null);
function rememberLoaded(recs,days,meta){
  store.last=Object.create(null);store.lastRec=Object.create(null);store.lastDays=Object.create(null);store.lastMeta=Object.create(null);
  store.nameIds={folder:Object.create(null),list:Object.create(null)};store.foreign=0;
  recs.forEach(function(r){
    if(r.type==='folder'||r.type==='list'){var k=nameKey(r.data.name);if(r.data.duplicate)k+='#'+r.order;if(!store.nameIds[r.type][k]||!r.deletedAt)store.nameIds[r.type][k]=r.id}
    if(!TYPES[r.type]){store.foreign++;return} // unknown type: leave it alone
    if(!r.deletedAt){store.last[r.id]=recKey(r);store.lastRec[r.id]=r}
  });
  days.forEach(function(d){store.lastDays[d.date]=canon(d.data)});
  ['settings','top'].forEach(function(m){if(meta[m]!==undefined)store.lastMeta[m]=canon(meta[m])});
}
function commitV3(){
  if(store.mode!=='v3'||!store.db)return Promise.resolve();
  if(store.writing){store.again=true;return store.writing}
  var p=writeDiff(store.db,buildAll(state),false).catch(function(e){storageError='Couldn’t save to this iPhone’s storage. Export a backup to be safe.';logMeta('errors',[String(e&&e.message||e)])});
  store.writing=p.then(function(){store.writing=null;if(store.again){store.again=false;return commitV3()}});
  return store.writing;
}
function logMeta(key,items){
  if(!store.db)return;
  try{var tx=store.db.transaction('meta','readwrite'),M=tx.objectStore('meta');var g=M.get(key);
    g.onsuccess=function(){var v=(g.result&&g.result.value)||[];v=v.concat(items.map(function(x){return {at:Date.now(),what:x}})).slice(-200);M.put({key:key,value:v})}}catch(e){}
}

/* ---------- reading ---------- */
function loadV3(db){
  return Promise.all([getAll(db,'records'),getAll(db,'days'),getAll(db,'meta')]).then(function(a){
    var meta={};a[2].forEach(function(m){meta[m.key]=m.value});
    return {recs:a[0],days:a[1],meta:meta};
  });
}
/* Startup repair: a record whose parent is missing is moved to the first folder / a list, like deleting a folder does today. */
function repairLinks(L){
  var broken=checkLinks(L.recs);if(!broken.length)return [];
  var live=L.recs.filter(function(r){return !r.deletedAt}),fixes=[];
  broken.forEach(function(r){
    var want=PARENT[r.type].ptype,target=live.filter(function(p){return p.type===want&&!p.data.hidden}).sort(function(a,b){return a.order-b.order})[0]
      ||live.filter(function(p){return p.type===want})[0];
    if(!target){target={id:want+':'+uid()+uid(),type:want,order:100000,parentId:null,deletedAt:null,links:[],data:{name:want==='folder'?'Personal':'General'}};if(want==='folder')target.data.hidden=false;L.recs.push(target);live.push(target)}
    fixes.push(r.id+': parent '+r.parentId+' missing, moved to '+target.data.name);r.parentId=target.id;
  });
  return fixes;
}

/* ---------- backups (same format as Export: restorable by every Daybook version) ---------- */
function backupCounts(st){return {habits:(st.habits||[]).length,tasks:(st.tasks||[]).length,notes:(st.notes||[]).length,days:Object.keys(st.log||{}).length}}
function putBackup(db,id,kind,raw,st){
  var b={id:id,kind:kind,created:Date.now(),appVersion:APP_VERSION,data:raw,counts:backupCounts(st||JSON.parse(raw))};
  var tx=db.transaction('backups','readwrite');tx.objectStore('backups').put(b);return txDone(tx).then(function(){return b});
}
function listBackups(){if(!store.db)return Promise.resolve([]);return getAll(store.db,'backups').then(function(a){return a.sort(function(x,y){return y.created-x.created})})}
function makeBackup(kind){
  if(store.mode!=='v3'||!store.db)return Promise.resolve(null);
  var raw=JSON.stringify(state),id=kind==='auto'?'auto-'+today():kind+'-'+Date.now();
  return putBackup(store.db,id,kind,raw,state).then(function(b){return pruneBackups().then(function(){return b})});
}
function pruneBackups(){
  return listBackups().then(function(all){
    var keep={auto:7,'pre-restore':5},n={},dels=[];
    all.forEach(function(b){if(keep[b.kind]){n[b.kind]=(n[b.kind]||0)+1;if(n[b.kind]>keep[b.kind])dels.push(b.id)}});
    if(!dels.length)return;var tx=store.db.transaction('backups','readwrite');dels.forEach(function(id){tx.objectStore('backups').delete(id)});return txDone(tx);
  });
}
function autoBackup(){
  if(store.mode!=='v3'||!store.db)return Promise.resolve();
  return reqP(store.db.transaction('backups','readonly').objectStore('backups').get('auto-'+today())).then(function(b){if(!b)return makeBackup('auto')}).catch(function(){});
}
function restoreFromBackup(id){
  return listBackups().then(function(all){
    var b=all.filter(function(x){return x.id===id})[0];if(!b)throw new Error('missing');
    var st=JSON.parse(b.data);if(!valid(st))throw new Error('invalid');
    return makeBackup('pre-restore').then(function(){return st});
  });
}

/* ---------- migration from the 1.0–1.1.2 store, verified before switch-over ---------- */
function readOriginal(){
  // Same choice 1.1.2 makes: IndexedDB copy unless the localStorage copy is newer.
  var lsRaw=null,ls=null;try{lsRaw=localStorage.getItem(KEY);ls=lsRaw?JSON.parse(lsRaw):null}catch(e){ls=null}
  if(!('indexedDB' in window))return Promise.resolve({ls:ls,lsRaw:lsRaw,idb:null,fallback:null});
  return openOld().then(function(db){
    var kv=db.transaction('kv','readonly').objectStore('kv');
    return Promise.all([reqP(kv.get('state')),reqP(kv.get('state-fallback'))]).then(function(v){db.close();return v}).catch(function(){db.close();return [null,null]});
  }).catch(function(){return [null,null]}).then(function(v){
    var fb=null;try{fb=JSON.parse(localStorage.getItem(FALLBACK_KEY)||'null')}catch(e){}
    if(!valid(fb)||(valid(v[1])&&(v[1].savedAt||0)>=(fb.savedAt||0)))fb=valid(v[1])?v[1]:null;
    return {ls:ls,lsRaw:lsRaw,idb:v[0],fallback:fb};
  });
}
function chooseOriginal(o){
  var lsOk=valid(o.ls),idbOk=valid(o.idb);
  if(idbOk&&(!lsOk||(o.idb.savedAt||0)>=(o.ls.savedAt||0)))return {st:o.idb,raw:JSON.stringify(o.idb),from:'indexedDB',other:lsOk?o.lsRaw:null};
  if(lsOk)return {st:o.ls,raw:o.lsRaw,from:'localStorage',other:idbOk?JSON.stringify(o.idb):null};
  return null;
}
function clearLive(db){var tx=db.transaction(['records','days','meta'],'readwrite');['records','days','meta'].forEach(function(n){tx.objectStore(n).clear()});return txDone(tx)}
function migrateToV3(db,orig){
  var report={from:orig?orig.from:'new install',startedAt:Date.now(),appVersion:APP_VERSION,warnings:[]};
  var built,inputCanon;
  return clearLive(db).then(function(){
    if(!orig)return;
    return reqP(db.transaction('backups','readonly').objectStore('backups').get('pre-v3')).then(function(prev){
      var steps=[];
      if(prev&&prev.data!==orig.raw)steps.push(putBackup(db,'pre-v3-'+prev.created,'pre-v3',prev.data));
      if(!prev||prev.data!==orig.raw)steps.push(putBackup(db,'pre-v3','pre-v3',orig.raw,orig.st));
      if(orig.other&&orig.other!==orig.raw)steps.push(putBackup(db,'pre-v3-other','pre-v3',orig.other));
      if(orig.fallbackRaw)steps.push(putBackup(db,'pre-v3-fallback','pre-v3',orig.fallbackRaw));
      return Promise.all(steps);
    });
  }).then(function(){
    store.nameIds={folder:Object.create(null),list:Object.create(null)};
    inputCanon=canon(state);built=buildAll(state);
    built.recs.forEach(function(r){var e=checkRecord(r,report.warnings);if(e)throw new Error('cannot store: '+e)});
    store.last=Object.create(null);store.lastRec=Object.create(null);store.lastDays=Object.create(null);store.lastMeta=Object.create(null);
    return writeDiff(db,built,true);
  }).then(function(){return loadV3(db)}).then(function(L){
    // 1) read-back must rebuild exactly the state the app is using
    if(checkLinks(L.recs).length)throw new Error('broken links after write');
    if(canon(fromRecords(L.recs,L.days,L.meta))!==inputCanon)throw new Error('read-back mismatch');
    if(!orig)return L;
    // 2) the pre-upgrade backup must be the original, byte for byte, and must restore cleanly (dry run)
    return reqP(db.transaction('backups','readonly').objectStore('backups').get('pre-v3')).then(function(b){
      if(!b||b.data!==orig.raw)throw new Error('backup mismatch');
      var copy=migrateCopy(JSON.parse(b.data)),ids={folder:Object.create(null),list:Object.create(null)},bb=buildAll(copy,ids);
      var dry=fromRecords(bb.recs,Object.keys(bb.days).map(function(d){return bb.days[d]}),bb.meta);
      if(canon(dry)!==canon(copy))throw new Error('dry-run restore mismatch');
      return L;
    });
  }).then(function(L){
    report.finishedAt=Date.now();report.counts={records:L.recs.length,days:L.days.length};report.verified=true;
    var tx=db.transaction('meta','readwrite');tx.objectStore('meta').put({key:'migration',value:report});tx.objectStore('meta').put({key:'schema',value:SCHEMA});
    return txDone(tx).then(function(){rememberLoaded(L.recs,L.days,L.meta);return report});
  });
}
function noteMigrationFailure(e){
  var info={};try{info=JSON.parse(localStorage.getItem('daybook3-migration')||'{}')}catch(x){}
  info.fails=(info.fails||0)+1;info.lastError=String(e&&e.message||e);info.at=Date.now();
  try{localStorage.setItem('daybook3-migration',JSON.stringify(info))}catch(x){}
}

/* ---------- legacy fallback = 1.1.2 behavior (without history pruning) ---------- */
function legacySave(){
  if(!idb)return Promise.resolve();
  var tx=idb.transaction('kv','readwrite');tx.objectStore('kv').put(JSON.parse(JSON.stringify(state)),'state-fallback');
  return txDone(tx).then(function(){storageError=''}).catch(function(){storageError='Couldn’t save to this iPhone’s storage. Export a backup to be safe.'});
}

/* ---------- public API used by the rest of the app (same names as 1.1.2) ---------- */
function saveIDB(){if(store.mode==='v3')return commitV3();if(store.mode==='legacy')return legacySave();return Promise.resolve()}
function saveLocal(){
  state.savedAt=Date.now();
  if(store.mode==='pending'){store.dirty=true;return}
  try{localStorage.setItem(store.mode==='legacy'?FALLBACK_KEY:KEY,JSON.stringify(state))}catch(e){}
  clearTimeout(saveT);saveT=setTimeout(saveIDB,200);
}
function persist(){saveLocal();pushSyncSoon()}
function settle(mode){store.mode=mode;if(store.dirty){store.dirty=false;saveLocal()}}
function adopt(st){state=st;migrate();lastDay=null;ensureDay();lookSig='';renderAll()}
function initStorage(){
  if(navigator.storage&&navigator.storage.persist){navigator.storage.persist().then(function(ok){storagePersisted=ok}).catch(function(){})}
  if(!('indexedDB' in window)){settle('legacy');return Promise.resolve()}
  return openDB3().then(function(db){
    store.db=db;idb=db;idbReady=true;
    return reqP(db.transaction('meta','readonly').objectStore('meta').get('schema')).then(function(s){
      if(s&&s.value===SCHEMA){
        return loadV3(db).then(function(L){
          var fixes=repairLinks(L);rememberLoaded(L.recs,L.days,L.meta);
          var v3=fromRecords(L.recs,L.days,L.meta),v3At=L.meta.savedAt||0;
          if(fixes.length)logMeta('repairs',fixes);
          if(valid(v3)&&v3At>=bootSavedAt){adopt(v3);settle('v3');if(fixes.length)return commitV3()}
          else{settle('v3');store.dirty=false;return commitV3()} // the fast-start copy is newer: save it
        });
      }
      // Not migrated yet (or a previous attempt was interrupted): migrate with verification.
      return readOriginal().then(function(o){
        var orig=chooseOriginal(o),work=orig&&orig.st;
        if(orig&&valid(o.fallback)&&(o.fallback.savedAt||0)>(orig.st.savedAt||0)){work=o.fallback;orig.fallbackRaw=JSON.stringify(o.fallback)}
        if(!orig&&valid(o.fallback))orig={st:o.fallback,raw:JSON.stringify(o.fallback),from:'fallback',other:null},work=o.fallback;
        if(work){state=clone(work);migrate();lastDay=null;ensureDay()}
        return migrateToV3(db,orig).then(function(rep){store.report=rep;try{localStorage.removeItem(FALLBACK_KEY)}catch(e){}settle('v3');lookSig='';renderAll()});
      }).catch(function(e){
        noteMigrationFailure(e);
        return clearLive(db).catch(function(){}).then(function(){
          db.close();store.db=null;
          return openOld().then(function(old){idb=old;settle('legacy')}).catch(function(){idb=null;settle('legacy')});
        });
      });
    });
  }).catch(function(){
    // daybook3 can't be opened at all: behave exactly like 1.1.2
    return openOld().then(function(old){idb=old;idbReady=true;settle('legacy')}).catch(function(){idbReady=false;settle('legacy');storageError='This browser blocked storage. Daybook is using a smaller backup store.'});
  }).then(function(){if(store.mode==='v3')return autoBackup()});
}
/* Erase all Daybook data: everything, including backups and the frozen original (an explicit request). */
function eraseStorage(){
  store.mode='pending';clearTimeout(saveT);
  var dbs=[];if(store.db){store.db.close();store.db=null}if(idb&&idb!==store.db){try{idb.close()}catch(e){}}idb=null;
  try{localStorage.removeItem(KEY);localStorage.removeItem(FALLBACK_KEY);localStorage.removeItem('daybook3-migration')}catch(e){}
  function del(n){return new Promise(function(res){var r=indexedDB.deleteDatabase(n);r.onsuccess=r.onerror=r.onblocked=function(){res()}})}
  return Promise.all([del(DB3),del('daybook')]).then(openDB3).then(function(db){
    store.db=db;idb=db;rememberLoaded([],[],{});
    return writeDiff(db,buildAll(state),true).then(function(){var tx=db.transaction('meta','readwrite');tx.objectStore('meta').put({key:'schema',value:SCHEMA});return txDone(tx)});
  }).then(function(){settle('v3')}).catch(function(){settle('legacy')});
}
window.addEventListener('pagehide',function(){clearTimeout(saveT);saveIDB()});
document.addEventListener('visibilitychange',function(){
  if(document.hidden){clearTimeout(saveT);saveIDB();return}
  ensureDay();lookSig='';renderAll();pushSyncSoon();
});
