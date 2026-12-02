/* Daybook: Start-up: first render, storage, service worker, timers.
   Plain script (not a module): all js/*.js files share one scope and load in the order listed in index.html. */
'use strict';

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
setInterval(function(){var k=today();if(k!==lastDay){ensureDay();renderAll();pushSyncSoon()}checkReminders()},15000);
setInterval(function(){if(ui.tab==='home'&&!ui.sheet&&!drag)renderAll()},5*60000);
