/* Daybook: Reminders: in-app alerts, notifications, the optional push server, backup export/import.
   Plain script (not a module): all js/*.js files share one scope and load in the order listed in index.html. */
'use strict';

/* ================= reminders ================= */
function hm(t){var p=String(t||'0:0').split(':');return (+p[0]||0)*60+(+p[1]||0)}
function allReminders(){
  var out=state.reminders.map(function(r){return {id:r.id,title:r.title,body:r.body||'',time:r.time,enabled:!!r.enabled,kind:r.kind||'custom',period:r.period}});
  state.habits.forEach(function(h){if(h.time)out.push({id:'h:'+h.id,title:h.name,body:'Tap to open Daybook and check it off.',time:h.time,enabled:!!h.remind,kind:'habit',habitId:h.id})});
  return out.sort(function(a,b){return hm(a.time)-hm(b.time)});
}
function skipToday(r){
  if(r.kind==='habit'){var h=state.habits.filter(function(x){return x.id===r.habitId})[0];return !!h&&isDone(h)}
  if(r.kind==='routine'&&r.period){var st=periodStats(r.period);return st.total>0&&st.done===st.total}
  if(r.kind==='water')return (dayRec().w||0)>=state.settings.waterGoal;
  return false;
}
function waterSlots(){
  var w=state.settings.water;if(!w||!w.remind)return [];
  var a=hm(w.start),b=hm(w.end),step=Math.max(1,+w.every||2)*60,out=[];
  if(b<=a)return out;
  for(var m=a;m<=b;m+=step)out.push(m);
  return out;
}
function waterOnTrack(m){
  var w=state.settings.water,g=state.settings.waterGoal,have=dayRec().w||0;
  if(have>=g)return true;
  var a=hm(w.start),b=hm(w.end),span=Math.max(1,b-a),el=Math.min(Math.max(0,m-a),b-a);
  return have>Math.floor(g*el/span);
}
function taskOnce(){
  return state.tasks.filter(function(t){return t.remind&&!t.done&&t.due&&t.time}).map(function(t){
    var p=t.due.split('-'),q=t.time.split(':');
    return {id:'t:'+t.id,title:t.title,body:'This task is due now.',at:new Date(+p[0],+p[1]-1,+p[2],+q[0],+q[1]).getTime()};
  });
}
function upcoming(n){
  var now=Date.now(),evs=[],start=parseYmd(today()).getTime();
  [0,1].forEach(function(off){
    var base=start+off*864e5;
    allReminders().forEach(function(r){if(!r.enabled)return;if(off===0&&skipToday(r))return;evs.push({at:base+hm(r.time)*6e4,title:r.title})});
    waterSlots().forEach(function(m){if(off===0&&waterOnTrack(m))return;evs.push({at:base+m*6e4,title:'Time for some water',water:true})});
  });
  taskOnce().forEach(function(t){evs.push({at:t.at,title:t.title})});
  var seenWater=false;
  return evs.filter(function(e){return e.at>now}).sort(function(a,b){return a.at-b.at}).filter(function(e){if(!e.water)return true;if(seenWater)return false;seenWater=true;return true}).sort(function(a,b){return a.at-b.at}).slice(0,n).map(function(e){
    var d=new Date(e.at),tm=t12(pad(d.getHours())+':'+pad(d.getMinutes()));
    var k=ymd(d);return {title:e.title,when:k===today()?tm:k===ymd(addDays(new Date(),1))?'Tmrw '+tm:fmtDay(k)+' '+tm};
  });
}
function notifSupported(){return 'Notification' in window&&'serviceWorker' in navigator}
function pushSupported(){return notifSupported()&&'PushManager' in window}
function perm(){return notifSupported()?Notification.permission:'unsupported'}
function notifSummary(){
  var p=perm(),push=state.settings.push;
  if(p==='granted')return push.connected?'On, even when closed':'On while open';
  if(p==='denied')return 'Blocked';
  if(!isStandalone())return 'Install first';
  return 'Not set up';
}

/* local reminders: shown while Daybook is open (a backup for the push server) */
var fired={};
function scheduleLocal(){}
function checkReminders(){
  var k=today(),m=nowMin(),now=Date.now(),push=state.settings.push.connected;
  function fire(id,title,body,tab){
    if(fired[k+id])return;fired[k+id]=1;
    banner(H.star,title,body,'blue',tab);
    if(!push)showLocal(title,body,tab,id);
  }
  allReminders().forEach(function(r){if(r.enabled&&hm(r.time)===m&&!skipToday(r))fire(r.id,r.title,r.body||'From Daybook',r.kind==='habit'||r.kind==='routine'?'habits':'home')});
  waterSlots().forEach(function(s){if(s===m&&!waterOnTrack(s))fire('w'+s,'Time for some water',(dayRec().w||0)+' of '+state.settings.waterGoal+' glasses so far.','home')});
  taskOnce().forEach(function(t){if(t.at<=now&&t.at>now-6e4)fire(t.id,t.title,t.body,'tasks')});
}
function showLocal(title,body,tab,tag){
  if(perm()!=='granted'||!('serviceWorker' in navigator))return Promise.resolve(false);
  return navigator.serviceWorker.ready.then(function(reg){
    return reg.showNotification(title,{body:body,icon:'icon-192.png',badge:'icon-192.png',tag:tag||'daybook',data:{tab:tab||'home'}}).then(function(){return true});
  }).catch(function(){return false});
}
function localTest(){
  if(perm()!=='granted'){toast(perm()==='denied'?'Notifications are blocked in iPhone Settings.':'Turn on notifications first.');return}
  showLocal('Daybook test','This is how your reminders will look.','home','test').then(function(ok){toast(ok?'Test notification sent.':'This browser couldn’t show it.')});
}
function enableNotifications(){
  if(!notifSupported()){toast(isStandalone()?'This iPhone can’t show web notifications. Update to iOS 16.4 or later.':'Add Daybook to your Home Screen first, then open it from there.');return}
  Notification.requestPermission().then(function(p){
    toast(p==='granted'?'Notifications are on.':p==='denied'?'Notifications were blocked. You can allow them in iPhone Settings › Notifications › Daybook.':'Notifications are still off.');
    if(ui.sheet==='reminders')remindersSheet(true);
    pushSyncSoon();
  });
}

/* push server (Cloudflare Worker in push-server.js) */
function b64u(s){s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';var b=atob(s),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
function schedulePayload(){
  var skip=[],daily=[];
  allReminders().forEach(function(r){if(!r.enabled)return;daily.push({id:r.id,time:r.time,title:r.title,body:r.body||'From Daybook',tab:r.kind==='habit'||r.kind==='routine'?'habits':'home'});if(skipToday(r))skip.push(r.id)});
  waterSlots().forEach(function(m){daily.push({id:'w'+m,time:minToT(m),title:'Time for some water',body:'A glass now keeps you on track.',tab:'home'});if(waterOnTrack(m))skip.push('w'+m)});
  return {tz:(Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'),date:today(),daily:daily,skip:skip,
    once:taskOnce().filter(function(t){return t.at>Date.now()}).map(function(t){return {id:t.id,at:t.at,title:t.title,body:t.body,tab:'tasks'}})};
}
var pushT=null,lastPushBody='';
function pushSyncSoon(){
  var p=state.settings.push;if(!p||!p.connected||!p.url)return;
  clearTimeout(pushT);
  pushT=setTimeout(function(){
    var body=JSON.stringify({device:p.device,schedule:schedulePayload()});
    if(body===lastPushBody)return;
    fetch(p.url+'/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:body,keepalive:true}).then(function(r){if(r.ok){lastPushBody=body;p.lastSync=Date.now()}else if(r.status===404){p.connected=false;saveLocal()}}).catch(function(){});
  },1200);
}
function connectPush(){
  var input=$('#pushUrl'),url=(input?input.value:'').trim().replace(/\/+$/,'');
  if(!/^https:\/\/[^\s/]+/.test(url)){toast('Paste your server address. It starts with https://');return}
  if(!pushSupported()){toast(isStandalone()?'Push needs iOS 16.4 or later.':'Add Daybook to your Home Screen first, then open it from there.');return}
  var btn=$('[data-act="push-connect"]');if(btn){btn.disabled=true;btn.textContent='Connecting…'}
  var p=state.settings.push;
  (perm()==='granted'?Promise.resolve('granted'):Notification.requestPermission()).then(function(pm){
    if(pm!=='granted')throw new Error('Allow notifications to connect.');
    return fetch(url+'/vapid').then(function(r){if(!r.ok)throw new Error('That address didn’t answer like a Daybook server.');return r.json()});
  }).then(function(j){
    if(!j||!j.publicKey)throw new Error('That address didn’t answer like a Daybook server.');
    return navigator.serviceWorker.ready.then(function(reg){
      return reg.pushManager.getSubscription().then(function(old){return old?old.unsubscribe():null}).then(function(){
        return reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(j.publicKey)});
      });
    });
  }).then(function(sub){
    return fetch(url+'/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({device:p.device,subscription:sub.toJSON(),schedule:schedulePayload()})}).then(function(r){if(!r.ok)throw new Error('The server couldn’t save your subscription.')});
  }).then(function(){
    p.url=url;p.connected=true;p.connectedAt=Date.now();lastPushBody='';saveLocal();
    toast('Connected. Send a test to check it.');remindersSheet(true);
  }).catch(function(e){
    toast((e&&e.message)||'Couldn’t connect. Check the address and try again.');
    if(btn){btn.disabled=false;btn.textContent='Connect'}
  });
}
function testPush(){
  var p=state.settings.push;
  fetch(p.url+'/test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({device:p.device})}).then(function(r){
    return r.json().catch(function(){return {}}).then(function(j){
      if(r.ok)toast('Test sent. Lock your iPhone. It should arrive within a few seconds.');
      else toast(j.error||'The server couldn’t send it. Try reconnecting.');
    });
  }).catch(function(){toast('Couldn’t reach your server. Check your connection.')});
}
function disconnectPush(){
  var p=state.settings.push;
  fetch(p.url+'/unregister',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({device:p.device})}).catch(function(){});
  if('serviceWorker' in navigator)navigator.serviceWorker.ready.then(function(reg){return reg.pushManager.getSubscription()}).then(function(s){if(s)s.unsubscribe()}).catch(function(){});
  p.connected=false;saveLocal();toast('Disconnected.');remindersSheet(true);
}
var serverCode='';
function loadServerCode(){if(serverCode)return;fetch('push-server.js').then(function(r){return r.ok?r.text():''}).then(function(t){serverCode=t}).catch(function(){})}
function copyServerCode(el){
  if(!serverCode){toast('Still loading. Try again in a second.');loadServerCode();return}
  var done=function(){el.textContent='Copied!';setTimeout(function(){if(el.isConnected)el.textContent='Copy server code'},2000)};
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(serverCode).then(done,function(){fallbackCopy()})}else fallbackCopy();
  function fallbackCopy(){var ta=document.createElement('textarea');ta.value=serverCode;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();ta.setSelectionRange(0,ta.value.length);try{document.execCommand('copy');done()}catch(e){toast('Couldn’t copy. Open push-server.js from your site instead.')}ta.remove()}
}

/* reminders screen */
function remindersSheet(refresh){
  loadServerCode();
  var p=perm(),push=state.settings.push,w=state.settings.water,standalone=isStandalone();
  var status;
  if(!standalone&&p!=='granted')status='<div class="status"><span class="warn">●</span><div><b>Install Daybook first</b><span>iPhone only allows notifications from apps on your Home Screen. In Safari, tap Share, then Add to Home Screen, and open Daybook from the new icon.</span></div></div>';
  else if(p==='unsupported')status='<div class="status"><span class="bad">●</span><div><b>Notifications aren’t available</b><span>Web app notifications need iOS 16.4 or later.</span></div></div>';
  else if(p==='denied')status='<div class="status"><span class="bad">●</span><div><b>Notifications are blocked</b><span>Open iPhone Settings › Notifications › Daybook and turn on Allow Notifications.</span></div></div>';
  else if(p==='granted')status='<div class="status"><span class="ok">●</span><div><b>Notifications are allowed</b><span>'+(push.connected?'Your reminder server sends them, even when Daybook is closed.':'Without a reminder server, they only appear while Daybook is open.')+'</span></div></div>';
  else status='<div class="status"><span class="warn">●</span><div><b>Notifications are off</b><span>Turn them on so Daybook can remind you.</span></div></div><div style="padding:0 14px 14px"><button class="btn" data-act="notif-enable">Turn on notifications</button></div>';
  var server=push.connected
    ?'<div class="status"><span class="ok">●</span><div><b>Connected</b><span>'+esc(push.url.replace(/^https:\/\//,''))+'</span></div></div><div style="padding:0 14px 6px"><button class="btn" data-act="push-test">Send a test notification</button><button class="btn secondary" data-act="push-disconnect">Disconnect</button></div>'
    :'<div class="frow"><label class="sr" for="pushUrl">Server address</label><input type="text" id="pushUrl" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://daybook-push.you.workers.dev" value="'+esc(push.url||'')+'"></div><div style="padding:4px 14px 6px"><button class="btn" data-act="push-connect">Connect</button></div>';
  var rows=allReminders().map(function(r){
    return '<div class="frow rrow" data-rid="'+esc(r.id)+'"><span class="switch"><input type="checkbox" data-f="on" data-rid="'+esc(r.id)+'" aria-label="'+esc(r.title)+' on"'+(r.enabled?' checked':'')+'><span></span></span>'+
      '<button class="lbl" style="text-align:left;min-width:0" data-act="rem-edit" data-rid="'+esc(r.id)+'">'+esc(r.title)+'<span class="kind">'+esc(r.kind==='custom'?'other':r.kind)+'</span></button>'+
      '<label class="sr" for="rt-'+esc(r.id)+'">Time</label><input type="time" id="rt-'+esc(r.id)+'" data-f="time" data-rid="'+esc(r.id)+'" value="'+esc(r.time)+'"></div>';
  }).join('');
  var html=head('Reminders','Done','','')+'<div class="sheet-body">'+
    '<div class="glabel">Notifications</div><div class="group">'+status+'</div>'+
    '<div class="glabel">Reminder server</div><div class="group">'+server+'</div>'+
    '<p class="ghint">iPhone web apps can’t schedule notifications on their own. A small free server (a Cloudflare Worker) sends each reminder at its time, so it arrives even when Daybook is closed. '+(push.connected?'':'<a href="#" data-act="noop" onclick="document.getElementById(\'setupSteps\').open=true;return false">How to set it up</a>')+'</p>'+
    (push.connected?'':'<details id="setupSteps" class="card" style="padding:14px 16px;margin-bottom:18px"><summary style="font-weight:650">Set up your free reminder server (about 10 minutes)</summary><ol class="steps" style="margin-top:12px">'+
      '<li>Tap <b>Copy server code</b> below.</li>'+
      '<li>In Safari, go to <b>dash.cloudflare.com</b> and sign up for free.</li>'+
      '<li>Open <b>Workers &amp; Pages</b> › <b>Create</b> › <b>Create Worker</b>. Name it <b>daybook-push</b> and tap <b>Deploy</b>.</li>'+
      '<li>Tap <b>Edit code</b>, select everything in the editor, paste, and tap <b>Deploy</b>.</li>'+
      '<li>Go to <b>Storage &amp; Databases</b> › <b>KV</b> › <b>Create</b>, and name it <b>daybook</b>.</li>'+
      '<li>Back in your worker: <b>Settings</b> › <b>Bindings</b> › <b>Add</b> › <b>KV namespace</b>. Variable name <b>DAYBOOK</b>, namespace <b>daybook</b>. Save.</li>'+
      '<li><b>Settings</b> › <b>Trigger events</b> › <b>Add</b> › <b>Cron trigger</b>. Choose <b>Every minute</b> (<span class="code" style="padding:1px 5px">* * * * *</span>). Save.</li>'+
      '<li>Copy your worker’s address (it ends in <b>.workers.dev</b>), paste it above, and tap <b>Connect</b>.</li>'+
    '</ol><button class="btn secondary" data-act="copy-server">Copy server code</button></details>')+
    '<div class="glabel">Daily reminders</div><div class="group" id="remList">'+(rows||'<div class="empty">No reminders yet.</div>')+'</div>'+
    '<button class="btn secondary" data-act="rem-new">'+I.plus.replace('width="24" height="24"','width="18" height="18"')+'Add a reminder</button>'+
    '<p class="ghint">Habit reminders come from each habit’s time. Edit them in Habits. Once a habit or routine is done for the day, its remaining reminder for that day is skipped.</p>'+
    '<div class="glabel">Water reminders</div><div class="group">'+
      '<div class="frow"><label for="wRem">Remind me to drink water</label><span class="switch"><input type="checkbox" id="wRem" role="switch"'+(w.remind?' checked':'')+'><span></span></span></div>'+
      '<div class="frow"><label for="wStart">From</label><input type="time" id="wStart" value="'+esc(w.start)+'"></div>'+
      '<div class="frow"><label for="wEnd">Until</label><input type="time" id="wEnd" value="'+esc(w.end)+'"></div>'+
      '<div class="frow"><label for="wEvery">Every</label><select id="wEvery">'+[1,2,3].map(function(v){return '<option value="'+v+'"'+(+w.every===v?' selected':'')+'>'+v+(v===1?' hour':' hours')+'</option>'}).join('')+'</select></div>'+
    '</div><p class="ghint">Water reminders are skipped when you’ve reached your goal or you’re ahead of pace.</p>'+
    (p==='granted'?'<button class="btn secondary" data-act="local-test">Show a test notification now</button>':'')+
    '</div>';
  if(refresh&&ui.sheet==='reminders'){var s=$('#sheet');var top=$('.sheet-body',s)?$('.sheet-body',s).scrollTop:0;s.innerHTML='<div class="grabber" aria-hidden="true"></div>'+html;var b=$('.sheet-body',s);if(b)b.scrollTop=top;return}
  openSheet('reminders',html,true);
}
function reminderInput(el){
  var id=el.getAttribute('data-rid'),f=el.getAttribute('data-f');if(!id)return;
  if(id.indexOf('h:')===0){var h=state.habits.filter(function(x){return x.id===id.slice(2)})[0];if(!h)return;
    if(f==='on')h.remind=el.checked;if(f==='time'&&el.value)h.time=el.value;}
  else{var r=state.reminders.filter(function(x){return x.id===id})[0];if(!r)return;
    if(f==='on')r.enabled=el.checked;if(f==='time'&&el.value)r.time=el.value;}
  persist();renderAll();
}
function waterReminderInput(){
  var w=state.settings.water;
  w.remind=$('#wRem').checked;w.start=$('#wStart').value||w.start;w.end=$('#wEnd').value||w.end;w.every=+$('#wEvery').value||2;
  if(hm(w.end)<=hm(w.start))toast('“Until” needs to be later than “From”.');
  persist();renderAll();
}
function reminderEditor(id){
  var r=id?state.reminders.filter(function(x){return x.id===id})[0]:null;
  ui.sheet=null;
  ui.sh={id:r?r.id:null,kind:r?r.kind:'custom'};
  var kinds=[['custom','Other'],['routine','Routine'],['water','Water']];
  var html='<div class="sheet-head"><button class="textbtn l" data-act="rem-back">Back</button><h2 id="sheetTitle">'+(r?'Edit Reminder':'New Reminder')+'</h2><button class="textbtn r" data-act="rem-save">Save</button></div>'+
    '<div class="sheet-body">'+
    '<div class="group"><div class="frow"><label class="sr" for="reTitle">Title</label><input type="text" id="reTitle" class="big-input" placeholder="Reminder title" maxlength="60" value="'+esc(r?r.title:'')+'"></div>'+
    '<div class="frow"><label class="sr" for="reBody">Message</label><input type="text" id="reBody" placeholder="Message (optional)" maxlength="120" value="'+esc(r?r.body:'')+'"></div>'+
    '<div class="frow"><label for="reTime">Time</label><input type="time" id="reTime" value="'+esc(r?r.time:'08:00')+'"></div></div>'+
    '<div class="glabel">Type</div><div class="seg" id="reKind" role="group" aria-label="Type">'+kinds.map(function(k){return '<button type="button" data-act="re-kind" data-k="'+k[0]+'" aria-pressed="'+(ui.sh.kind===k[0])+'">'+k[1]+'</button>'}).join('')+'</div>'+
    '<div class="group" id="rePerRow"'+(ui.sh.kind==='routine'?'':' hidden')+'><div class="frow"><label for="rePer">Routine</label><select id="rePer">'+PERIODS.map(function(x){return '<option value="'+x.k+'"'+(r&&r.period===x.k?' selected':'')+'>'+x.label+'</option>'}).join('')+'</select></div></div>'+
    '<p class="ghint">Routine reminders are skipped once that routine is done. Water reminders are skipped once you hit your goal.</p>'+
    (r?'<button class="danger-btn" data-act="rem-delete">Delete Reminder</button>':'')+
    '</div>';
  openSheet('remedit',html,true);
}
function reminderEditorInput(){}
function saveReminderEditor(){
  var title=$('#reTitle').value.trim(),time=$('#reTime').value;
  if(!title){toast('Give the reminder a title');$('#reTitle').focus();return}
  if(!time){toast('Pick a time');return}
  var vals={title:title,body:$('#reBody').value.trim(),time:time,kind:ui.sh.kind,period:ui.sh.kind==='routine'?$('#rePer').value:undefined};
  if(ui.sh.id){var r=state.reminders.filter(function(x){return x.id===ui.sh.id})[0];if(r)Object.keys(vals).forEach(function(k){r[k]=vals[k]})}
  else{vals.id=uid();vals.enabled=true;state.reminders.push(vals)}
  persist();renderAll();toast('Reminder saved');remindersSheet();
}
function deleteReminder(id){
  var i=state.reminders.findIndex(function(r){return r.id===id});if(i<0)return;
  var r=state.reminders.splice(i,1)[0];persist();renderAll();remindersSheet();
  toast('Reminder deleted',function(){state.reminders.splice(i,0,r);persist();renderAll();if(ui.sheet==='reminders')remindersSheet(true)});
}

/* backup */
function exportBackup(){
  var data=JSON.stringify({app:'Daybook',format:2,exportedAt:new Date().toISOString(),state:state},null,1);
  var name='daybook-backup-'+today()+'.json';
  var blob=new Blob([data],{type:'application/json'});
  var file=null;try{file=new File([blob],name,{type:'application/json'})}catch(e){}
  if(file&&navigator.canShare&&navigator.canShare({files:[file]})){
    navigator.share({files:[file],title:'Daybook backup'}).then(function(){toast('Backup saved.')}).catch(function(e){if(e&&e.name!=='AbortError')download()});
  }else download();
  function download(){var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1500);toast('Backup downloaded.')}
}
function backupsSheet(){
  ui.sh={};
  openSheet('backups',head('Automatic backups','Close','','')+'<div class="sheet-body" id="bkBody"><div class="empty">Loading…</div></div>');
  listBackups().then(function(all){var b=$('#bkBody');if(!b)return;
    var label={'pre-v3':'Before the 1.2 upgrade (your original)','auto':'Daily backup','pre-restore':'Before a restore'};
    b.innerHTML=(all.length?'<div class="group">'+all.map(function(x){var c=x.counts||{};
      return '<div class="frow"><span class="lbl" style="font-size:15px">'+esc(label[x.kind]||x.kind)+'<span class="row-sub">'+esc(fmtStamp(x.created))+' · '+c.habits+' habits, '+c.tasks+' tasks, '+c.notes+' notes, '+c.days+' days</span></span>'+
        '<button class="textbtn" data-act="bk-restore" data-id="'+esc(x.id)+'">Restore</button></div>'}).join('')+'</div>':'<div class="empty">No automatic backups yet. Daybook makes one each day.</div>')+
      '<p class="ghint">Daybook keeps one backup per day for the last 7 days, plus your original from before the 1.2 upgrade. Restoring first saves a copy of your current data.</p>';
  }).catch(function(){var b=$('#bkBody');if(b)b.innerHTML='<div class="empty">Automatic backups aren’t available on this device.</div>'});
}
function restoreAuto(id,el){
  if(!el.classList.contains('confirm')){el.classList.add('confirm');el.textContent='Tap to confirm';setTimeout(function(){if(el.isConnected){el.classList.remove('confirm');el.textContent='Restore'}},4000);return}
  restoreFromBackup(id).then(function(st){
    var old=JSON.stringify(state);state=keepDashboard(st);migrate();lastDay=null;persist();ensureDay();closeSheet();renderAll();
    toast('Backup restored.',function(){state=JSON.parse(old);migrate();lastDay=null;persist();ensureDay();renderAll()});
  }).catch(function(){toast('That backup couldn’t be restored.')});
}
function importBackup(f){
  var rd=new FileReader();
  rd.onload=function(){
    try{
      var obj=JSON.parse(rd.result),st=obj&&obj.state?obj.state:obj;
      if(!valid(st))throw new Error('bad');
      makeBackup('pre-restore');
      var old=JSON.stringify(state);state=keepDashboard(st);migrate();lastDay=null;persist();ensureDay();closeSheet();renderAll();
      toast('Backup restored.',function(){state=JSON.parse(old);migrate();lastDay=null;persist();ensureDay();renderAll()});
    }catch(e){toast('That file isn’t a Daybook backup.')}
  };
  rd.readAsText(f);
}

