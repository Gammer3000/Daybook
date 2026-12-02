/* Daybook: Start-up: first render, storage, service worker, timers. If anything here throws, a plain safe-start
   screen offers to export your raw data or restore a backup file, so a bug can never lock you out of your data.
   Plain script (not a module): all js/*.js files share one scope and load in the order listed in index.html. */
'use strict';

function safeStart(err){
  var box=document.createElement('div');
  box.setAttribute('style','position:fixed;inset:0;z-index:99;background:#f6f5f2;color:#1c1c1e;font:16px/1.45 -apple-system,system-ui,sans-serif;padding:calc(env(safe-area-inset-top) + 32px) 24px 24px;overflow:auto');
  box.innerHTML='<h1 style="font-size:26px;margin:0 0 8px">Daybook couldn’t start</h1><p style="margin:0 0 20px;color:#555">Your data is still on this iPhone. Save a copy now, then try again. If it keeps happening, restore a backup file.</p>'+
    '<button id="ssExport" style="display:block;width:100%;height:50px;border:0;border-radius:13px;background:#2f7bf5;color:#fff;font:600 16px system-ui;margin-bottom:12px">Export my data</button>'+
    '<label style="display:block;text-align:center;height:50px;line-height:50px;border-radius:13px;background:#fff;color:#2f7bf5;font:600 16px system-ui;margin-bottom:12px">Restore a backup file<input id="ssFile" type="file" accept="application/json,.json" style="display:none"></label>'+
    '<button id="ssRetry" style="display:block;width:100%;height:50px;border:0;border-radius:13px;background:#fff;color:#1c1c1e;font:600 16px system-ui">Try again</button>'+
    '<p style="margin-top:20px;font-size:12px;color:#888;word-break:break-word">'+String(err&&err.message||err).replace(/[<>&]/g,'')+'</p>';
  document.body.appendChild(box);
  document.getElementById('ssRetry').onclick=function(){location.reload()};
  document.getElementById('ssExport').onclick=function(){
    function all(name,stores){return new Promise(function(res){try{var r=indexedDB.open(name);r.onsuccess=function(){var db=r.result,out={},left=0;
      var have=stores.filter(function(n){return db.objectStoreNames.contains(n)});if(!have.length){db.close();res(out);return}
      have.forEach(function(n){left++;var q=db.transaction(n,'readonly').objectStore(n);var g=q.getAll(),k=q.getAllKeys();g.onsuccess=function(){k.onsuccess=function(){out[n]={keys:k.result,values:g.result};if(--left===0){db.close();res(out)}}};g.onerror=function(){if(--left===0){db.close();res(out)}}})};
      r.onerror=function(){res({})}}catch(e){res({})}})}
    Promise.all([all('daybook',['kv']),all('daybook3',['records','days','meta','backups'])]).then(function(a){
      var ls={};try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(/^daybook/.test(k))ls[k]=localStorage.getItem(k)}}catch(e){}
      var data=JSON.stringify({app:'Daybook',kind:'safe-start-export',exportedAt:new Date().toISOString(),localStorage:ls,daybook:a[0],daybook3:a[1]});
      var blob=new Blob([data],{type:'application/json'}),u=URL.createObjectURL(blob),x=document.createElement('a');
      x.href=u;x.download='daybook-rescue-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(x);x.click();
    });
  };
  document.getElementById('ssFile').onchange=function(e){
    var f=e.target.files&&e.target.files[0];if(!f)return;var rd=new FileReader();
    rd.onload=function(){try{var o=JSON.parse(rd.result),st=o&&o.state?o.state:o;
      if(!(st&&st.settings&&Array.isArray(st.habits)&&Array.isArray(st.tasks)&&Array.isArray(st.notes)&&st.log))throw 0;
      st.savedAt=Date.now();localStorage.setItem('daybook-pwa-v1',JSON.stringify(st));location.reload()}catch(x){e.target.parentNode.firstChild.textContent='That file isn’t a Daybook backup. Try another.'}};
    rd.readAsText(f);
  };
}

try{
  if(location.hostname==='localhost'&&localStorage.getItem('daybook-test-crash'))throw new Error('Test crash (localhost only)');
  loadInitialState();
  /* ================= start ================= */
  var h0=(location.hash||'').replace('#','');
  if(['home','habits','tasks','notes'].indexOf(h0)>=0)ui.tab=h0;
  applyLook(true);ensureDay();renderAll();
  initStorage().then(function(){scheduleLocal();pushSyncSoon()});
  if('serviceWorker' in navigator&&location.protocol!=='file:'){
    navigator.serviceWorker.register('sw.js').catch(function(){});
    navigator.serviceWorker.addEventListener('message',function(ev){if(ev.data&&ev.data.type==='open-tab')setTab(ev.data.tab||'home')});
  }
  setInterval(function(){var k=today();if(k!==lastDay){ensureDay();renderAll();pushSyncSoon()}checkReminders();applyLook()},15000); // applyLook: catches Light/Dark or Reduce Motion changes iOS didn't announce
  setInterval(function(){if(ui.tab==='home'&&!ui.sheet&&!drag)renderAll()},5*60000);
}catch(err){
  try{console.error(err)}catch(e){}
  safeStart(err);
}
