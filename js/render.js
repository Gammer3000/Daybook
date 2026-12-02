/* Daybook: Screens: Home, Habits, Tasks, Notes, and the master render.
   Plain script (not a module): all js/*.js files share one scope and load in the order listed in index.html. */
'use strict';

/* ================= render: Home ================= */
function greeting(){var h=new Date().getHours();return h<5?'Good night':h<12?'Good morning':h<17?'Good afternoon':'Good evening'}
function renderHome(){
  var s=state.settings,total=required().length,done=doneReq(),pct=Math.round(pctToday()*100),st=streak();
  var C=2*Math.PI*51,off=C*(1-pct/100);
  var d=new Date();
  var full=d.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
  var msg=allDone()?'<b>Every habit done.</b> Enjoy the rest of your day.':
    pct>=goal()*100?'<b>Today counts toward your streak.</b> Keep going if you have it in you.':
    pct>=50?'<b>Over halfway there.</b> '+(total-done)+' habits left today.':
    done>0?'<b>Good start.</b> '+(total-done)+' habits to go, one at a time.':
    '<b>Fresh day, fresh start.</b> Begin with something small.';
  var dayIdx=Math.floor((parseYmd(today())-new Date(d.getFullYear(),0,0))/864e5);
  var r=dayRec(),w=r.w||0,g=s.waterGoal;
  var html=installHint()+'<header class="top"><div><div class="eyebrow">'+esc(full)+'</div><h1 class="title">'+greeting()+(s.name?', '+esc(s.name):'')+'</h1></div>'+
    '<div class="top-actions"><button class="rbtn" data-act="settings" aria-label="Settings">'+I.gear+'</button></div></header>'+
    '<section class="card" aria-label="Today’s progress"><div class="summary">'+
      '<div class="ring" role="img" aria-label="'+pct+'% of habits done"><svg viewBox="0 0 118 118"><circle class="trk" cx="59" cy="59" r="51"/><circle class="val" cx="59" cy="59" r="51" style="stroke-dasharray:'+C.toFixed(1)+';stroke-dashoffset:'+off.toFixed(1)+'"/></svg><div class="ring-c"><b class="num">'+pct+'%</b><span>today</span></div></div>'+
      '<div class="sum-r">'+
        '<div class="stat">'+tile('star','lilac','sm')+'<div><b class="num">'+done+'<span style="display:inline;font-size:15px;color:var(--faint)"> / '+total+'</span></b><span>habits done</span></div></div>'+
        '<div class="stat">'+tile('flame','peach','sm')+'<div><b class="num">'+st+'</b><span>day streak'+(best()>st?' · best '+best():'')+'</span></div></div>'+
      '</div></div>'+
      '<p class="msg">'+msg+'</p>'+
      '<div class="week" aria-label="Last 7 days">'+week().map(function(x){return '<div class="wd'+(x.hit?' hit':'')+(x.today?' today':'')+'"><i style="--h:'+Math.round(x.p*100)+'%"></i>'+x.l+'</div>'}).join('')+'</div>'+
    '</section>'+
    (allDone()?'<section class="card celebrate" role="status">'+'<span class="tile lg" style="background:var(--card);color:var(--i-green)" aria-hidden="true">'+H.trophy+'</span>'+'<div><b>All habits complete!</b><span>You took care of yourself today. Streak: '+st+(st===1?' day':' days')+'.</span></div></section>':'')+
    '<section class="card quote">'+tile('sun','yellow')+'<div><p>'+esc(QUOTES[dayIdx%QUOTES.length])+'</p><small>Today’s thought · new every morning</small></div></section>'+
    waterCard()+taskProgressCard()+upcomingCard()+
    '<div class="sec"><h2>Today’s priorities</h2><button class="textbtn" data-act="tab" data-tab="tasks">See all</button></div>'+priorities()+
    '<div class="sec"><h2>Routines</h2><button class="textbtn" data-act="tab" data-tab="habits">Edit</button></div>'+
    PERIODS.map(routineCard).join('')+
    syncLine();
  return html;
}
function isStandalone(){return !!(navigator.standalone||(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches))}
function installHint(){
  if(isStandalone()||state.settings.hideInstall)return '';
  return '<section class="card hint" role="note">'+tile('star','blue','sm')+'<div><b>Install Daybook</b><span>In Safari, tap Share <svg class="share-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg> then <b style="display:inline">Add to Home Screen</b>. Notifications only work after installing.</span></div><button class="x" data-act="hide-install" aria-label="Dismiss">×</button></section>';
}
function todaysTasks(){
  var k=today();
  return state.tasks.filter(function(t){return (!t.done&&t.due&&t.due<=k)||(t.done&&t.doneAt&&ymd(new Date(t.doneAt))===k)||(t.done&&t.due===k)});
}
function taskProgressCard(){
  var list=todaysTasks(),d=list.filter(function(t){return t.done}).length,open=state.tasks.filter(function(t){return !t.done}).length;
  var pct=list.length?Math.round(d/list.length*100):0;
  return '<section class="card tprog" aria-label="Task progress"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:10px"><b style="font-size:16px">Tasks today</b><span class="row-sub">'+open+' open in total</span></div>'+
    '<div class="bar"><span style="width:'+pct+'%"></span></div><span class="row-sub">'+(list.length?d+' of '+list.length+' due today done':'Nothing due today')+'</span></section>';
}
function upcomingCard(){
  var up=upcoming(3);
  return '<div class="sec"><h2>Upcoming reminders</h2><button class="textbtn" data-act="reminders">Edit</button></div>'+
    '<div class="list">'+(up.length?up.map(function(u){return '<div class="urow"><span class="t">'+esc(u.when)+'</span><span class="row-main"><span class="row-title" style="font-size:15px">'+esc(u.title)+'</span></span></div>'}).join(''):'<div class="empty">No reminders turned on.</div>')+'</div>';
}
function waterCard(){
  var s=state.settings,w=dayRec().w||0,g=s.waterGoal,oz=s.glassOz;
  var dots='';for(var i=0;i<Math.max(g,w);i++)dots+='<i class="'+(i<w?'on':'')+(ui.wNew&&i===w-1?' new':'')+'"></i>';
  return '<section class="card water" style="margin-top:calc(12px*var(--d))" aria-label="Water">'+
    '<button class="dropbox" data-act="drop-tap" aria-label="Water drop, '+w+' of '+g+' glasses. Tap to splash.">'+dropCanvas('home',w/g)+'</button>'+
    '<button class="drop-btn" data-act="water-sheet" aria-label="Open water tracker">'+
    '<span class="water-main"><b class="num">'+w+' <small>/ '+g+' glasses</small></b><span class="row-sub">'+(w*oz)+' of '+(g*oz)+' oz'+(w>=g?' · goal reached':'')+'</span><span class="glasses" aria-hidden="true">'+dots+'</span></span></button>'+
    '<div class="wbtns"><button class="addw" data-act="water-add" aria-label="Add a glass of water">'+I.plus+'</button>'+
    (w>0?'<button class="subw" data-act="water-sub" aria-label="Remove a glass">Undo</button>':'<span class="subw" aria-hidden="true">&nbsp;</span>')+'</div></section>';
}
function dropCanvas(role,p){return '<canvas class="pxdrop" data-role="'+role+'" data-p="'+Math.max(0,Math.min(1,p||0)).toFixed(3)+'" width="68" height="72" role="img" aria-label="Pixel water drop '+Math.round(Math.min(1,p||0)*100)+'% full"></canvas>'}
function priorities(){
  var k=today();
  var list=state.tasks.filter(function(t){return !t.done}).sort(function(a,b){
    var ad=a.due&&a.due<=k?0:1,bd=b.due&&b.due<=k?0:1;return (ad-bd)||taskSort(a,b)}).slice(0,3);
  if(!list.length)return '<div class="list"><div class="empty">No open tasks. Enjoy the free time.</div></div>';
  return '<div class="list">'+list.map(function(t){return taskRow(t)}).join('')+'</div>';
}
function routineCard(p){
  var hs=periodHabits(p.k),st=periodStats(p.k),open=!!ui.open[p.k];
  var pct=st.total?Math.round(st.done/st.total*100):0;
  var opening=ui.justOpened===p.k;
  return '<section class="card routine'+(open?' open':'')+'" data-period="'+p.k+'">'+
    '<button class="routine-head" data-act="toggle-routine" data-period="'+p.k+'" aria-expanded="'+open+'">'+tile(p.icon,p.color)+
      '<span class="row-main"><b>'+p.label+(p.k===curPeriod()?' <span class="row-sub" style="display:inline;font-weight:500">· now</span>':'')+'</b><span class="minibar"><span style="width:'+pct+'%"></span></span></span>'+
      '<span class="count num">'+st.done+'/'+st.total+'</span><span class="chev">'+I.chev+'</span></button>'+
    '<div class="rlist'+(opening?' opening':'')+'">'+(hs.length?hs.map(function(h){return habitRow(h,false)}).join(''):'<div class="empty">No habits here yet.</div>')+'</div></section>';
}
function habitRow(h,manage){
  var on=isDone(h),at=doneAt(h);
  var when=on?'Done '+t12(minToT(at)):(h.time?t12(h.time):'');
  return '<div class="row hrow'+(on?' done':'')+'" data-hid="'+esc(h.id)+'">'+
    (manage?'<button class="minus" data-act="habit-delete" aria-label="Delete '+esc(h.name)+'">'+I.minus+'</button>':'')+
    '<button class="row-main" data-act="habit-toggle" style="display:flex;align-items:center;gap:12px;text-align:left" aria-pressed="'+on+'" aria-label="'+esc(h.name)+(on?', done':', not done')+'">'+
      tile(h.icon,h.color)+'<span class="row-main"><span class="row-title">'+esc(h.name)+(h.optional?'<span class="opt">Optional</span>':'')+'</span>'+(when?'<span class="when">'+esc(when)+'</span>':'')+'</span>'+ckHtml(on)+'</button>'+
    (manage?'<button class="info" data-act="habit-edit" aria-label="Edit '+esc(h.name)+'">'+I.info+'</button><span class="grip" tabindex="0" role="button" data-grip="1" aria-label="Reorder '+esc(h.name)+'. Use arrow keys.">'+I.grip+'</span>':'')+
  '</div>';
}
function syncLine(){
  return '<p class="sync">'+esc(storageError||'Saved on this iPhone · works offline')+'</p>';
}

/* ================= render: Habits ================= */
function renderHabits(){
  var total=required().length,done=doneReq(),pct=Math.round(pctToday()*100),st=streak();
  var p=ui.hPeriod,list=periodHabits(p),ps=periodStats(p);
  return '<header class="top"><div><div class="eyebrow">'+done+' of '+total+' done today</div><h1 class="title">Habits</h1></div>'+
    '<div class="top-actions"><button class="textbtn" data-act="habit-editmode">'+(ui.edit?'Done':'Edit')+'</button><button class="rbtn fill" data-act="habit-new" aria-label="New habit">'+I.plus+'</button></div></header>'+
    '<section class="card hsum"><div class="hsum-top"><b class="num">'+pct+'%</b><span>Resets at midnight. History is kept.</span></div>'+
      '<div class="bar"><span style="width:'+pct+'%"></span></div>'+
      '<div class="pills"><span class="pill flame">'+H.flame+st+'-day streak</span><span class="pill">'+H.trophy+'Best '+best()+'</span><span class="pill">'+H.target+'Streak goal '+state.settings.streakGoal+'%</span></div></section>'+
    '<div style="height:14px"></div>'+
    '<div class="seg" role="group" aria-label="Routine">'+PERIODS.map(function(x){var s=periodStats(x.k);return '<button data-act="hperiod" data-period="'+x.k+'" aria-pressed="'+(p===x.k)+'">'+x.label+'<span class="n">'+s.done+'/'+s.total+'</span></button>'}).join('')+'</div>'+
    '<div class="list'+(ui.edit?' edit':'')+'" id="hlist" data-period="'+p+'">'+
      list.map(function(h){return habitRow(h,true)}).join('')+
      '<button class="row addrow" data-act="habit-new" data-period="'+p+'">'+'<span class="tile">'+I.plus+'</span><span class="row-main">Add a '+per(p).label.toLowerCase()+' habit</span></button>'+
    '</div>'+
    (ui.edit?'<p class="sync">Drag the handles to reorder. Tap the red button to delete.</p>':'<p class="sync">Tap a habit to check it off. Tap ⓘ to edit.</p>')+
    '<div class="sec"><h2>Hydration</h2></div>'+waterCard().replace('margin-top:12px','margin-top:0');
}

/* ================= render: Tasks ================= */
function taskRow(t){
  var meta=[];if(t.due)meta.push(dueLabel(t));meta.push('<span><i class="cat-dot" style="background:'+catColor(t.category)+'"></i>'+esc(t.category||'General')+'</span>');
  return '<div class="row trow'+(t.done?' done':'')+'" data-tid="'+esc(t.id)+'">'+
    '<button data-act="task-toggle" aria-pressed="'+t.done+'" aria-label="'+(t.done?'Mark not done: ':'Complete: ')+esc(t.title)+'" style="padding:6px;margin:-6px">'+ckHtml(t.done)+'</button>'+
    '<button class="row-main" data-act="task-edit" style="text-align:left"><span class="row-title">'+priMark(t.priority)+esc(t.title)+'</span><span class="row-sub">'+meta.join(' · ')+'</span></button></div>';
}
function renderTasks(){
  var k=today();
  var cats=categories();if(ui.tCat!=='all'&&cats.indexOf(ui.tCat)<0)ui.tCat='all';
  var scoped=state.tasks.filter(function(t){return ui.tCat==='all'||t.category===ui.tCat});
  var isToday=function(t){return !t.done&&t.due&&t.due<=k||(t.done&&t.doneAt&&ymd(new Date(t.doneAt))===k)};
  var counts={all:scoped.filter(function(t){return !t.done}).length,today:scoped.filter(function(t){return isToday(t)&&!t.done}).length,done:scoped.filter(function(t){return t.done}).length};
  var list=scoped.filter(function(t){return ui.tFilter==='all'?!t.done:ui.tFilter==='today'?isToday(t):t.done}).sort(taskSort);
  var html='<header class="top"><div><div class="eyebrow">'+counts.all+' open</div><h1 class="title">Tasks</h1></div><div class="top-actions"><button class="rbtn fill" data-act="task-new" aria-label="New task">'+I.plus+'</button></div></header>'+
    '<div class="seg" role="group" aria-label="Show">'+[['all','Open'],['today','Today'],['done','Done']].map(function(f){return '<button data-act="tfilter" data-f="'+f[0]+'" aria-pressed="'+(ui.tFilter===f[0])+'">'+f[1]+'<span class="n">'+counts[f[0]]+'</span></button>'}).join('')+'</div>'+
    '<div class="chips" role="group" aria-label="Category"><button class="chip" data-act="tcat" data-c="all" aria-pressed="'+(ui.tCat==='all')+'">All</button>'+cats.map(function(c){return '<button class="chip" data-act="tcat" data-c="'+esc(c)+'" aria-pressed="'+(ui.tCat===c)+'"><i class="cat-dot" style="background:'+catColor(c)+';margin:0"></i>'+esc(c)+'</button>'}).join('')+'</div>';
  if(!list.length){
    html+='<div class="list"><div class="empty">'+(ui.tFilter==='done'?'Nothing completed yet.':ui.tFilter==='today'?'Nothing due today.':'All clear. Tap + to add a task.')+'</div></div>';
  }else if(ui.tCat==='all'&&ui.tFilter!=='done'){
    var groups={};list.forEach(function(t){(groups[t.category||'General']=groups[t.category||'General']||[]).push(t)});
    Object.keys(groups).sort().forEach(function(c){html+='<div class="sec" style="margin-top:18px"><h2 style="font-size:17px;color:'+catColor(c)+'">'+esc(c)+'</h2><span class="row-sub">'+groups[c].length+'</span></div><div class="list">'+groups[c].map(taskRow).join('')+'</div>'});
  }else{
    html+='<div class="list">'+list.map(taskRow).join('')+'</div>';
  }
  if(ui.tFilter==='done'&&counts.done)html+='<button class="danger-btn" style="margin-top:18px" data-act="clear-done">Clear '+counts.done+' completed</button>';
  return html;
}

/* ================= render: Notes ================= */
function renderNotes(){
  var q=ui.nQ.trim().toLowerCase();
  var fs=state.folders.slice();
  var list=state.notes.filter(function(n){
    if(ui.nFolder==='pinned'&&!n.pinned)return false;
    if(ui.nFolder!=='all'&&ui.nFolder!=='pinned'&&n.folder!==ui.nFolder)return false;
    return !q||(n.title+' '+n.body).toLowerCase().indexOf(q)>=0;
  }).sort(function(a,b){return b.updated-a.updated});
  var pinned=list.filter(function(n){return n.pinned}),rest=list.filter(function(n){return !n.pinned});
  function rows(arr){return arr.map(function(n){var d=new Date(n.updated);return '<button class="row nrow'+(ui.enterNote===n.id?' enter':'')+'" data-act="note-open" data-nid="'+esc(n.id)+'"><span class="row-main"><span class="row-title">'+(n.pinned?'<span class="pin">'+I.pin+'</span>':'')+esc(n.title||'New note')+'</span><span class="row-sub">'+esc(fmtDay(ymd(d)))+' · '+esc(snippet(n))+'</span><span class="row-sub" style="font-size:12px;color:var(--faint)">'+esc(n.folder||'Notes')+' · created '+esc(MON[new Date(n.created).getMonth()]+' '+new Date(n.created).getDate())+'</span></span></button>'}).join('')}
  var html='<header class="top"><div><div class="eyebrow">'+state.notes.length+' notes</div><h1 class="title">Notes</h1></div><div class="top-actions"><button class="rbtn" data-act="folder-new" aria-label="New folder">'+I.folder+'</button><button class="rbtn fill" data-act="note-new" aria-label="New note">'+I.compose+'</button></div></header>'+
    '<label class="search">'+I.search+'<span class="sr">Search notes</span><input id="nSearch" type="search" placeholder="Search" value="'+esc(ui.nQ)+'" autocomplete="off"></label>'+
    '<div class="chips" role="group" aria-label="Folder"><button class="chip" data-act="nfolder" data-f="all" aria-pressed="'+(ui.nFolder==='all')+'">All</button><button class="chip" data-act="nfolder" data-f="pinned" aria-pressed="'+(ui.nFolder==='pinned')+'">Pinned</button>'+
      fs.map(function(f){return '<button class="chip" data-act="nfolder" data-f="'+esc(f)+'" aria-pressed="'+(ui.nFolder===f)+'">'+esc(f)+'</button>'}).join('')+'</div>'+
    '<div id="nlist">';
  if(!list.length)html+='<div class="list"><div class="empty">'+(q?'No notes match “'+esc(ui.nQ)+'”.':'No notes here yet.')+'</div></div>';
  else{
    if(pinned.length&&ui.nFolder!=='pinned')html+='<div class="glabel" style="margin-top:4px">Pinned</div><div class="list" style="margin-bottom:18px">'+rows(pinned)+'</div><div class="glabel">Notes</div>';
    var main=ui.nFolder==='pinned'?pinned:rest;
    html+=main.length?'<div class="list">'+rows(main)+'</div>':'';
  }
  return html+'</div>';
}

/* ================= master render ================= */
function renderAll(){
  ensureDay();syncToday();
  var y=window.scrollY,el=$('#screen');
  el.innerHTML=ui.tab==='home'?renderHome():ui.tab==='habits'?renderHabits():ui.tab==='tasks'?renderTasks():renderNotes();
  window.scrollTo(0,y);
  $$('.tab').forEach(function(t){if(t.getAttribute('data-tab')===ui.tab)t.setAttribute('aria-current','page');else t.removeAttribute('aria-current')});
  applyLook();
  if(ui.justOpened||ui.enterNote||ui.wNew)setTimeout(function(){ui.justOpened=null;ui.enterNote=null;ui.wNew=false},0);
  DROP.mount();
}
var TABS=['home','habits','tasks','notes'];
function setTab(t){
  if(t===ui.tab){window.scrollTo({top:0,behavior:reduced()?'auto':'smooth'});return}
  var dir=TABS.indexOf(t)>TABS.indexOf(ui.tab)?'in-r':'in-l';
  ui.scroll[ui.tab]=window.scrollY;ui.tab=t;ui.edit=false;
  var el=$('#screen');el.classList.remove('screen','in-r','in-l');void el.offsetWidth;el.classList.add('screen',dir);
  var tb=$('.tab[data-tab="'+t+'"]');if(tb){tb.classList.remove('bounce');void tb.offsetWidth;tb.classList.add('bounce');setTimeout(function(){tb.classList.remove('bounce')},600)}
  renderAll();window.scrollTo(0,ui.scroll[t]||0);
  try{history.replaceState(null,'','#'+t)}catch(e){}
}
function applyAccent(){applyLook()}
function mixHex(hex,amt){var n=parseInt(hex.slice(1),16),r=n>>16,g=n>>8&255,b=n&255;function m(c){return Math.round(c+(255-c)*amt)}return 'rgb('+m(r)+','+m(g)+','+m(b)+')'}


