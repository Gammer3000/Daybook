/* Daybook: the Home dashboard (1.3) — widgets, built-in layouts, edit mode, countdowns.
   Plain script (not a module): all js/*.js files share one scope and load in the order listed in index.html.

   Data (all in the shared store, never copies of other data):
   - state.layouts[]    records type "layout":    {id, name, base, widgets:[{id, kind, size, settings, color, hidden}]}
   - state.countdowns[] records type "countdown": {id, title, date:'YYYY-MM-DD', time:'', color}
   - state.settings.dashboard = {activeLayoutId}
   Widgets read tasks, habits, days, reminders and settings directly when they render. */
'use strict';

/* ---------------- widget registry ---------------- */
var W_COLORS=['theme'].concat(COLORS);
var WIDGETS={
  greeting:{name:'Greeting and clock',desc:'Good morning, the date and an optional clock.',sizes:['M','L'],defaults:{clock:false,seconds:false,name:true}},
  progress:{name:'Daily progress',desc:'Your habit ring, streak and the last 7 days.',sizes:['S','L'],defaults:{msg:true,week:true}},
  habits:{name:'Habit progress',desc:'Your routines; check habits off right here.',sizes:['M','L'],defaults:{current:false}},
  tasks:{name:'Tasks due today',desc:'Your next tasks, due ones first.',sizes:['L'],defaults:{count:3,scope:'all'}},
  taskprogress:{name:'Task progress',desc:'How many of today’s tasks are done.',sizes:['M'],defaults:{}},
  tasksum:{name:'Tasks summary',desc:'A small tile: due today and overdue.',sizes:['S'],defaults:{}},
  water:{name:'Water',desc:'The pixel water drop and quick add.',sizes:['S','M'],defaults:{dots:true}},
  reminders:{name:'Upcoming reminders',desc:'Your next reminders.',sizes:['M','L'],defaults:{}},
  quote:{name:'Quote',desc:'A new thought every morning.',sizes:['M'],defaults:{}},
  countdown:{name:'Countdown',desc:'Days until something you’re looking forward to.',sizes:['S','M'],defaults:{cd:null,hours:false},multi:true},
  comingup:{name:'Coming up',desc:'Task deadlines, countdowns and reminders ahead.',sizes:['M','L'],defaults:{days:7}}
};
function wDef(kind){return WIDGETS[kind]||null}
var BUILTIN_LAYOUTS=[
  {id:'classic',name:'Classic',desc:'Today’s Home, exactly as it was',widgets:[['greeting','M',{clock:false}],['progress','L'],['quote','M'],['water','M'],['taskprogress','M'],['reminders','M'],['tasks','L',{count:3,scope:'all'}],['habits','L']]},
  {id:'today',name:'Today',desc:'A calmer overview of the day',widgets:[['greeting','M',{clock:true}],['progress','S'],['water','S'],['tasks','L',{count:5,scope:'today'}],['comingup','M',{days:7}],['habits','M']]},
  {id:'focus',name:'Focus day',desc:'Clock, tasks and deadlines for busy school days',widgets:[['greeting','L',{clock:true}],['tasksum','S'],['countdown','S'],['tasks','L',{count:8,scope:'today'}],['comingup','M',{days:3}],['taskprogress','M']]},
  {id:'wellness',name:'Wellness',desc:'Water and habits first',widgets:[['greeting','M'],['water','M'],['habits','L',{current:true}],['progress','S'],['countdown','S'],['quote','M']]},
  {id:'planner',name:'Planner',desc:'Everything coming up, two weeks ahead',widgets:[['greeting','M'],['comingup','L',{days:14}],['countdown','S'],['countdown','S'],['tasks','L',{count:5,scope:'all'}],['reminders','L']]}
];
function builtin(id){return BUILTIN_LAYOUTS.filter(function(b){return b.id===id})[0]||null}
function widgetFrom(spec){var d=wDef(spec[0]);return {id:'w'+uid(),kind:spec[0],size:spec[1],settings:Object.assign({},d?d.defaults:{},spec[2]||{}),color:'theme',hidden:false}}
function layoutFromBuiltin(id,name){var b=builtin(id);return {id:'L'+uid(),name:name||b.name,base:id,widgets:b.widgets.map(widgetFrom)}}
/* Called from migrate(): every install has at least Classic, and a valid active layout. */
function ensureDashboard(){
  var s=state.settings;
  if(!Array.isArray(state.layouts))state.layouts=[];
  if(!Array.isArray(state.countdowns))state.countdowns=[];
  /* repair damaged entries (a partial copy, a hand-edited backup) instead of failing to start; unknown widget kinds are kept for newer versions */
  state.layouts=state.layouts.filter(function(l){return l&&typeof l==='object'&&l.id!=null});
  state.layouts.forEach(function(l){
    l.id=String(l.id);if(typeof l.name!=='string'||!l.name.trim())l.name='Layout';
    if(!Array.isArray(l.widgets))l.widgets=[];
    l.widgets=l.widgets.filter(function(w){return w&&typeof w==='object'&&w.id!=null&&typeof w.kind==='string'});
    l.widgets.forEach(function(w){w.id=String(w.id);if(!w.settings||typeof w.settings!=='object'||Array.isArray(w.settings))w.settings={};
      var d=wDef(w.kind);if(d&&d.sizes.indexOf(w.size)<0)w.size=d.sizes[0]});
  });
  state.countdowns=state.countdowns.filter(function(c){return c&&typeof c==='object'&&c.id!=null});
  state.countdowns.forEach(function(c){c.id=String(c.id);if(typeof c.title!=='string')c.title=String(c.title==null?'Countdown':c.title);if(typeof c.date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(c.date))c.date=today()});
  if(!state.layouts.length)state.layouts.push(layoutFromBuiltin('classic'));
  if(!s.dashboard||typeof s.dashboard!=='object')s.dashboard={};
  if(!state.layouts.some(function(l){return l&&l.id===s.dashboard.activeLayoutId}))s.dashboard.activeLayoutId=state.layouts[0].id;
}
/* a backup made before 1.3 (or while rolled back to 1.2.1) has no layouts: restoring it keeps the current Home layouts and countdowns */
function keepDashboard(st){
  if(!st||!state)return st;var cp=function(x){return JSON.parse(JSON.stringify(x))};
  if(!Array.isArray(st.layouts)){st.layouts=cp(state.layouts||[]);st.settings=st.settings||{};if(!st.settings.dashboard&&state.settings.dashboard)st.settings.dashboard=cp(state.settings.dashboard)}
  if(!Array.isArray(st.countdowns))st.countdowns=cp(state.countdowns||[]);
  return st;
}
function activeLayout(){var id=state.settings.dashboard&&state.settings.dashboard.activeLayoutId;return state.layouts.filter(function(l){return l.id===id})[0]||state.layouts[0]}
function wset(w,k){var d=wDef(w.kind);var s=w.settings||{};return k in s?s[k]:(d&&d.defaults[k])}

/* ---------------- widget renderers (the 7 Home sections reuse their exact original HTML) ---------------- */
function homeDate(){return new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}
function clockText(sec){var d=new Date(),h=d.getHours();return (h%12||12)+':'+pad(d.getMinutes())+(sec?':'+pad(d.getSeconds()):'')+(h>=12?' PM':' AM')}
function greetInner(w){
  var s=state.settings,name=wset(w,'name')!==false&&s.name?', '+esc(s.name):'',clk=wset(w,'clock'),sec=wset(w,'seconds');
  if(w.size==='L')return '<div><div class="clockbig num" data-clock="'+(sec?'s':'m')+'">'+clockText(sec)+'</div><div class="eyebrow">'+esc(homeDate())+'</div><h1 class="title gsm">'+greeting()+name+'</h1></div>';
  return '<div><div class="eyebrow">'+esc(homeDate())+(clk?' · <span data-clock="'+(sec?'s':'m')+'">'+clockText(sec)+'</span>':'')+'</div><h1 class="title">'+greeting()+name+'</h1></div>';
}
function progressHTML(w){
  var total=required().length,done=doneReq(),pct=Math.round(pctToday()*100),st=streak();
  if(w.size==='S'){var C2=2*Math.PI*30,o2=C2*(1-pct/100);
    return '<section class="card wsm" aria-label="Today’s progress"><div class="ring sm" role="img" aria-label="'+pct+'% of habits done"><svg viewBox="0 0 72 72"><circle class="trk" cx="36" cy="36" r="30"/><circle class="val" cx="36" cy="36" r="30" style="stroke-dasharray:'+C2.toFixed(1)+';stroke-dashoffset:'+o2.toFixed(1)+'"/></svg><div class="ring-c"><b class="num">'+pct+'%</b></div></div>'+
      '<span class="wsm-l"><b class="num">'+done+'/'+total+'</b> habits · '+st+'-day streak</span></section>';}
  var C=2*Math.PI*51,off=C*(1-pct/100);
  var msg=allDone()?'<b>Every habit done.</b> Enjoy the rest of your day.':
    pct>=goal()*100?'<b>Today counts toward your streak.</b> Keep going if you have it in you.':
    pct>=50?'<b>Over halfway there.</b> '+(total-done)+' habits left today.':
    done>0?'<b>Good start.</b> '+(total-done)+' habits to go, one at a time.':
    '<b>Fresh day, fresh start.</b> Begin with something small.';
  return '<section class="card" aria-label="Today’s progress"><div class="summary">'+
      '<div class="ring" role="img" aria-label="'+pct+'% of habits done"><svg viewBox="0 0 118 118"><circle class="trk" cx="59" cy="59" r="51"/><circle class="val" cx="59" cy="59" r="51" style="stroke-dasharray:'+C.toFixed(1)+';stroke-dashoffset:'+off.toFixed(1)+'"/></svg><div class="ring-c"><b class="num">'+pct+'%</b><span>today</span></div></div>'+
      '<div class="sum-r">'+
        '<div class="stat">'+tile('star','lilac','sm')+'<div><b class="num">'+done+'<span style="display:inline;font-size:15px;color:var(--faint)"> / '+total+'</span></b><span>habits done</span></div></div>'+
        '<div class="stat">'+tile('flame','peach','sm')+'<div><b class="num">'+st+'</b><span>day streak'+(best()>st?' · best '+best():'')+'</span></div></div>'+
      '</div></div>'+
      (wset(w,'msg')!==false?'<p class="msg">'+msg+'</p>':'')+
      (wset(w,'week')!==false?'<div class="week" aria-label="Last 7 days">'+week().map(function(x){return '<div class="wd'+(x.hit?' hit':'')+(x.today?' today':'')+'"><i style="--h:'+Math.round(x.p*100)+'%"></i>'+x.l+'</div>'}).join('')+'</div>':'')+
    '</section>'+
    (allDone()?'<section class="card celebrate" role="status">'+'<span class="tile lg" style="background:var(--card);color:var(--i-green)" aria-hidden="true">'+H.trophy+'</span>'+'<div><b>All habits complete!</b><span>You took care of yourself today. Streak: '+st+(st===1?' day':' days')+'.</span></div></section>':'');
}
function quoteHTML(){
  var d=new Date(),dayIdx=Math.floor((parseYmd(today())-new Date(d.getFullYear(),0,0))/864e5);
  return '<section class="card quote">'+tile('sun','yellow')+'<div><p>'+esc(QUOTES[dayIdx%QUOTES.length])+'</p><small>Today’s thought · new every morning</small></div></section>';
}
function waterSmall(w){
  var s=state.settings,v=dayRec().w||0,g=s.waterGoal;
  return '<section class="card wsm water-s" aria-label="Water"><button class="dropbox" data-act="drop-tap" aria-label="Water drop, '+v+' of '+g+' glasses. Tap to splash.">'+dropCanvas('home',v/g)+'</button>'+
    '<span class="wsm-l"><b class="num">'+v+'/'+g+'</b> glasses</span><button class="addw sm" data-act="water-add" aria-label="Add a glass of water">'+I.plus+'</button></section>';
}
function waterHTML(w){
  if(w.size==='S')return waterSmall(w);
  return waterCard(wset(w,'dots')===false);
}
function tasksHTML(w){
  var k=today(),n=+wset(w,'count')||3,scope=wset(w,'scope');
  var list=state.tasks.filter(function(t){return !t.done&&(scope!=='today'||(t.due&&t.due<=k))}).sort(function(a,b){
    var ad=a.due&&a.due<=k?0:1,bd=b.due&&b.due<=k?0:1;return (ad-bd)||taskSort(a,b)}).slice(0,n);
  var body=list.length?'<div class="list">'+list.map(function(t){return taskRow(t)}).join('')+'</div>':
    '<div class="list"><div class="empty">'+(scope==='today'?'Nothing due today.':'No open tasks. Enjoy the free time.')+'</div></div>';
  return '<div class="sec"><h2>Today’s priorities</h2><button class="textbtn" data-act="tab" data-tab="tasks">See all</button></div>'+body;
}
function tasksumHTML(){
  var k=today(),due=state.tasks.filter(function(t){return !t.done&&t.due===k}).length,late=state.tasks.filter(function(t){return !t.done&&t.due&&t.due<k}).length;
  return '<button class="card wsm wtap" data-act="tab" data-tab="tasks" aria-label="'+due+' tasks due today, '+late+' overdue">'+tile('star','blue','sm')+
    '<span class="wbig num">'+due+'</span><span class="wsm-l">due today'+(late?' · <span class="late">'+late+' overdue</span>':'')+'</span></button>';
}
function remindersHTML(w){
  if(w.size!=='L')return upcomingCard();
  var up=upcoming(5);
  return '<div class="sec"><h2>Upcoming reminders</h2><button class="textbtn" data-act="reminders">Edit</button></div>'+
    '<div class="list">'+(up.length?up.map(function(u){return '<div class="urow"><span class="t">'+esc(u.when)+'</span><span class="row-main"><span class="row-title" style="font-size:15px">'+esc(u.title)+'</span></span></div>'}).join(''):'<div class="empty">No reminders turned on.</div>')+'</div>';
}
function habitsHTML(w){
  if(w.size==='M'){
    return '<section class="card hsm" aria-label="Habit progress">'+PERIODS.map(function(p){var st=periodStats(p.k),pct=st.total?Math.round(st.done/st.total*100):0;
      return '<button class="hsm-row" data-act="goto-period" data-period="'+p.k+'">'+tile(p.icon,p.color,'sm')+'<span class="row-main"><b>'+p.label+'</b><span class="minibar"><span style="width:'+pct+'%"></span></span></span><span class="count num">'+st.done+'/'+st.total+'</span></button>'}).join('')+'</section>';
  }
  var ps=wset(w,'current')?PERIODS.filter(function(p){return p.k===curPeriod()}):PERIODS;
  return '<div class="sec"><h2>Routines</h2><button class="textbtn" data-act="tab" data-tab="habits">Edit</button></div>'+ps.map(routineCard).join('');
}
function cdById(id){return (state.countdowns||[]).filter(function(c){return c.id===id})[0]||null}
function cdDays(c){var a=parseYmd(today()),b=parseYmd(c.date);return Math.round((b-a)/864e5)}
function cdLabel(c,hours){
  var n=cdDays(c);
  if(hours&&c.time&&n>=0&&n<=2){var at=parseYmd(c.date).getTime()+hm(c.time)*6e4,ms=at-Date.now();if(ms>0){var hh=Math.floor(ms/36e5),mm=Math.floor(ms%36e5/6e4);return {big:hh+'h '+mm+'m',small:'to go'}}}
  return n>1?{big:String(n),small:'days to go'}:n===1?{big:'1',small:'day to go'}:n===0?{big:'Today',small:''}:{big:String(-n),small:(n===-1?'day':'days')+' ago'};
}
function countdownHTML(w){
  var c=cdById(wset(w,'cd'));
  if(!c)return '<button class="card wsm wtap cd-empty" data-act="cd-pick" data-wid="'+esc(w.id)+'">'+tile('star','peach','sm')+'<span class="wsm-l"><b>Countdown</b><br>Tap to choose one</span></button>';
  var L=cdLabel(c,wset(w,'hours')),col=COLORS.indexOf(c.color)>=0?c.color:'peach';
  if(w.size==='S')return '<button class="card wsm wtap cd" data-act="cd-edit" data-cid="'+esc(c.id)+'" aria-label="'+esc(c.title)+': '+esc(L.big+' '+L.small)+'">'+tile('star',col,'sm')+
    '<span class="wbig num">'+esc(L.big)+'</span><span class="wsm-l">'+esc(L.small)+'</span><span class="wsm-t">'+esc(c.title)+'</span></button>';
  return '<button class="card wmd wtap cd" data-act="cd-edit" data-cid="'+esc(c.id)+'">'+tile('star',col)+'<span class="row-main"><span class="row-title">'+esc(c.title)+'</span><span class="row-sub">'+esc(fmtDay(c.date))+(c.time?', '+esc(t12(c.time)):'')+'</span></span>'+
    '<span class="cd-num"><b class="num">'+esc(L.big)+'</b><small>'+esc(L.small)+'</small></span></button>';
}
function comingItems(days){
  var k=today(),end=ymd(addDays(new Date(),days)),out=[];
  state.tasks.forEach(function(t){if(!t.done&&t.due&&t.due>=k&&t.due<=end)out.push({d:t.due,t:t.time||'',title:t.title,kind:'task',id:t.id})});
  (state.countdowns||[]).forEach(function(c){if(c.date>=k&&c.date<=end)out.push({d:c.date,t:c.time||'',title:c.title,kind:'countdown',id:c.id})});
  upcoming(6).forEach(function(u){if(/^\d/.test(u.when))out.push({d:k,t:'',title:u.title,kind:'reminder',when:u.when})});
  return out.sort(function(a,b){return (a.d+(a.t||'99')).localeCompare(b.d+(b.t||'99'))});
}
function comingHTML(w){
  var days=+wset(w,'days')||7,items=comingItems(days).slice(0,w.size==='L'?8:4);
  var ic={task:['tasksTab','blue'],countdown:['star','peach'],reminder:['bell','lilac']};
  return '<div class="sec"><h2>Coming up</h2><span class="row-sub">next '+days+' days</span></div><div class="list">'+(items.length?items.map(function(x){
    var when=x.when||(fmtDay(x.d)+(x.t?', '+t12(x.t):'')),act=x.kind==='task'?'data-act="task-edit" data-tid="'+esc(x.id)+'"':x.kind==='countdown'?'data-act="cd-edit" data-cid="'+esc(x.id)+'"':'data-act="reminders"';
    return '<button class="urow cu" '+act+'><span class="tile sm c-'+ic[x.kind][1]+'" aria-hidden="true">'+(I[ic[x.kind][0]]||H.star)+'</span><span class="row-main"><span class="row-title" style="font-size:15px">'+esc(x.title)+'</span><span class="row-sub">'+esc(when)+'</span></span></button>'}).join(''):
    '<div class="empty">Nothing coming up in the next '+days+' days.</div>')+'</div>';
}
function renderWidget(w){
  switch(w.kind){
    case 'greeting':return '<header class="top greet-w">'+greetInner(w)+'</header>';
    case 'progress':return progressHTML(w);
    case 'quote':return quoteHTML();
    case 'water':return waterHTML(w);
    case 'taskprogress':return taskProgressCard();
    case 'tasks':return tasksHTML(w);
    case 'tasksum':return tasksumHTML();
    case 'reminders':return remindersHTML(w);
    case 'habits':return habitsHTML(w);
    case 'countdown':return countdownHTML(w);
    case 'comingup':return comingHTML(w);
  }
  return ui.dashEdit?'<div class="card wsm"><span class="wsm-l">This widget needs a newer version of Daybook.</span></div>':'';
}
function colorStyle(w){var c=w.color;if(!c||c==='theme'||COLORS.indexOf(c)<0)return '';return ' style="--card:var(--p-'+c+');--accent:var(--i-'+c+');--accent-soft:var(--card)"'}

/* ---------------- Home ---------------- */
function homeActions(){return '<div class="top-actions"><button class="rbtn" data-act="settings" aria-label="Settings">'+I.gear+'</button></div>'}
function renderDashboard(){
  var L=activeLayout(),vis=L.widgets.filter(function(w){return !w.hidden&&(wDef(w.kind)||ui.dashEdit)});
  if(ui.dashEdit)return renderEditMode(L,vis);
  var html='',i=0;
  // The greeting sits in the header next to Settings when it comes first (exactly like 1.2); otherwise Home keeps a plain header.
  if(vis[0]&&vis[0].kind==='greeting'){html+='<header class="top"'+(vis[0].size==='L'?' data-big="1"':'')+'>'+greetInner(vis[0])+homeActions()+'</header>';i=1}
  else html+='<header class="top bare"><div></div>'+homeActions()+'</header>';
  for(;i<vis.length;i++){
    var w=vis[i];
    if(w.size==='S'){var nx=vis[i+1]&&vis[i+1].size==='S'?vis[i+1]:null;
      html+='<div class="wrow">'+wrap(w,true)+(nx?wrap(nx,true):'<div class="w ws ghost"></div>')+'</div>';if(nx)i++;continue}
    html+=wrap(w,false);
  }
  return html;
}
function wrap(w,small){return '<div class="w'+(small?' ws':'')+'" data-wid="'+esc(w.id)+'"'+colorStyle(w)+'>'+renderWidget(w)+'</div>'}

/* ---------------- edit mode ---------------- */
var undoStack=[];
function snapshot(){return JSON.stringify({layouts:state.layouts,countdowns:state.countdowns,active:state.settings.dashboard.activeLayoutId})}
function dashChange(label,fn,noToast){
  var before=snapshot();fn();
  if(snapshot()===before)return;
  undoStack.push(before);if(undoStack.length>40)undoStack.shift();
  persist('core');renderAllFlip();
  if(!noToast)toast(label,dashUndo);
}
function dashUndo(){
  var s=undoStack.pop();if(!s)return;
  var o=JSON.parse(s);state.layouts=o.layouts;state.countdowns=o.countdowns;state.settings.dashboard.activeLayoutId=o.active;
  ensureDashboard();persist('core');renderAllFlip();if(ui.sheet==='wset')closeSheet();
  toast('Undone');
}
function renderAllFlip(){
  var before={};$$('[data-wid]').forEach(function(el){before[el.getAttribute('data-wid')]=el.getBoundingClientRect()});
  renderAll();
  if(motion()!=='full')return;
  $$('[data-wid]').forEach(function(el){var b=before[el.getAttribute('data-wid')];if(!b)return;var a=el.getBoundingClientRect(),dx=b.left-a.left,dy=b.top-a.top;
    if(!dx&&!dy||getComputedStyle(el).display==='contents')return;
    el.style.transition='none';el.style.transform='translate('+dx+'px,'+dy+'px)';void el.offsetWidth;el.style.transition='transform .36s var(--spring)';el.style.transform='';
    setTimeout(function(){el.style.transition='';el.style.transform=''},400)});
}
function enterEdit(){if(ui.dashEdit)return;ui.dashEdit=true;undoStack=[];if(ui.tab!=='home')setTab('home');renderAll();window.scrollTo(0,0)}
function exitEdit(){ui.dashEdit=false;renderAll()}
function renderEditMode(L,vis){
  var ver=L.base&&builtin(L.base);
  var html='<header class="top dedit-top"><div><div class="eyebrow">Edit Home</div><h1 class="title">'+esc(L.name)+'</h1></div>'+
    '<div class="top-actions"><button class="textbtn" data-act="dash-undo"'+(undoStack.length?'':' disabled')+'>Undo</button><button class="rbtn fill" data-act="dash-done" aria-label="Done editing">'+I.checkPlain+'</button></div></header>'+
    '<div class="chips lchips" role="group" aria-label="Layouts">'+state.layouts.map(function(l){return '<button class="chip" data-act="dl-switch" data-lid="'+esc(l.id)+'" aria-pressed="'+(l.id===L.id)+'">'+esc(l.name)+'</button>'}).join('')+
      '<button class="chip" data-act="dl-new" aria-label="New layout">'+I.plus.replace('width="24" height="24"','width="16" height="16"')+'New</button><button class="chip" data-act="dl-menu" aria-label="Layout options">•••</button></div>'+
    '<p class="ghint dhint">Drag <b>≡</b> to move. Changes save as you go; Undo reverses the last change.</p>';
  for(var i=0;i<vis.length;i++){
    var w=vis[i];
    if(w.size==='S'){var nx=vis[i+1]&&vis[i+1].size==='S'?vis[i+1]:null;html+='<div class="wrow">'+editWrap(w,true,i,vis.length)+(nx?editWrap(nx,true,i+1,vis.length):'<div class="w ws ghost"></div>')+'</div>';if(nx)i++;continue}
    html+=editWrap(w,false,i,vis.length);
  }
  if(!vis.length)html+='<div class="card empty">This layout is empty. Add a widget below.</div>';
  html+='<button class="btn secondary dadd" data-act="dw-add">'+I.plus.replace('width="24" height="24"','width="18" height="18"')+'Add widget</button>'+
    (ver?'<button class="btn secondary" data-act="dl-reset">Reset “'+esc(L.name)+'” to its original layout</button>':'')+
    '<button class="btn secondary" data-act="dl-classic">Restore the Classic layout</button>';
  return html;
}
function editWrap(w,small,i,n){
  var d=wDef(w.kind),name=d?d.name:'Unavailable widget',sizes=d?d.sizes:[w.size];
  return '<div class="w we'+(small?' ws':'')+'" data-wid="'+esc(w.id)+'"'+colorStyle(w)+'>'+
    '<div class="wtool"><button class="wgrip" data-wgrip="1" aria-label="Move '+esc(name)+'. Drag, or use the arrow keys." aria-roledescription="drag handle">'+I.grip+'</button>'+
      (small?'':'<span class="wname">'+esc(name)+'</span>')+
      (sizes.length>1?'<button class="wbtn wsize" data-act="dw-size" aria-label="Size '+w.size+'. Change size">'+w.size+'</button>':'')+
      '<button class="wbtn" data-act="dw-settings" aria-label="'+esc(name)+' settings">'+I.gear+'</button>'+
      '<button class="wbtn wminus" data-act="dw-hide" aria-label="Hide '+esc(name)+'">'+I.minus+'</button></div>'+
    '<div class="wbody" inert>'+renderWidget(w)+'</div></div>';
}
function findW(id){var L=activeLayout();return L.widgets.filter(function(w){return w.id===id})[0]}
function visibleIds(){return activeLayout().widgets.filter(function(w){return !w.hidden&&(wDef(w.kind)||ui.dashEdit)}).map(function(w){return w.id})}
function moveWidget(id,toVisIndex){
  dashChange('Moved',function(){
    var L=activeLayout(),vis=visibleIds(),from=vis.indexOf(id);if(from<0)return;
    toVisIndex=Math.max(0,Math.min(vis.length-1,toVisIndex));if(from===toVisIndex)return;
    vis.splice(from,1);vis.splice(toVisIndex,0,id);
    var hidden=L.widgets.filter(function(w){return vis.indexOf(w.id)<0});
    L.widgets=vis.map(findW).concat(hidden);
  },true);
}
function cycleSize(id){var w=findW(id),d=wDef(w.kind);if(!d||d.sizes.length<2)return;
  dashChange('Size changed',function(){w.size=d.sizes[(d.sizes.indexOf(w.size)+1)%d.sizes.length]},true)}
function hideWidget(id){var w=findW(id);dashChange((wDef(w.kind)||{name:'Widget'}).name+' hidden',function(){w.hidden=true})}

/* dragging by the handle: pointer events, auto-scroll near edges, insertion bar, drop with FLIP */
var wdrag=null;
document.addEventListener('pointerdown',function(e){
  var g=e.target.closest&&e.target.closest('[data-wgrip]');if(!g||!ui.dashEdit)return;
  e.preventDefault();var el=g.closest('[data-wid]'),id=el.getAttribute('data-wid');
  var items=$$('#screen .we').map(function(x){return {id:x.getAttribute('data-wid'),el:x}});
  wdrag={id:id,el:el,startY:e.clientY,startX:e.clientX,y:e.clientY,x:e.clientX,items:items,target:null,pid:e.pointerId,raf:0,moved:false};
  try{g.setPointerCapture(e.pointerId)}catch(x){}
  el.classList.add('lifting');
  var bar=document.createElement('div');bar.className='dropbar';bar.hidden=true;document.body.appendChild(bar);wdrag.bar=bar;
  wdrag.raf=requestAnimationFrame(dragTick);
});
document.addEventListener('pointermove',function(e){if(!wdrag||e.pointerId!==wdrag.pid)return;e.preventDefault();wdrag.x=e.clientX;wdrag.y=e.clientY;if(Math.abs(wdrag.y-wdrag.startY)+Math.abs(wdrag.x-wdrag.startX)>6)wdrag.moved=true},{passive:false});
function dragTick(){
  if(!wdrag)return;var d=wdrag,edge=90,vh=window.innerHeight;
  if(d.y<edge)window.scrollBy(0,-Math.ceil((edge-d.y)/6));else if(d.y>vh-edge-20)window.scrollBy(0,Math.ceil((d.y-(vh-edge-20))/6));
  var r0=d.el.getBoundingClientRect();
  d.el.style.transform='translate('+(d.x-d.startX)*(d.el.classList.contains('ws')?1:0)+'px,'+(d.y-(d.startY))+'px) scale(1.02)';
  // target = the slot before the first other widget whose centre is below/right of the finger
  var others=d.items.filter(function(it){return it.id!==d.id}),idx=others.length;
  for(var i=0;i<others.length;i++){var r=others[i].el.getBoundingClientRect(),cy=r.top+r.height/2;
    if(d.y<cy-4||(Math.abs(d.y-cy)<r.height/2&&r.width<window.innerWidth*0.6&&d.x<r.left+r.width/2&&d.y>r.top)){idx=i;break}}
  d.target=idx;
  var ref=others[idx]?others[idx].el.getBoundingClientRect():(others.length?others[others.length-1].el.getBoundingClientRect():r0);
  d.bar.hidden=!d.moved;d.bar.style.top=(others[idx]?ref.top-7:ref.bottom+5)+'px';d.bar.style.left=ref.left+'px';d.bar.style.width=ref.width+'px';
  d.raf=requestAnimationFrame(dragTick);
}
function wEndDrag(e,cancel){
  if(!wdrag||(e&&e.pointerId!==wdrag.pid))return;var d=wdrag;wdrag=null;cancelAnimationFrame(d.raf);d.bar.remove();
  d.el.classList.remove('lifting');d.el.style.transform='';
  if(cancel||!d.moved||d.target===null)return;
  var vis=visibleIds(),others=vis.filter(function(x){return x!==d.id}),to=d.target;
  var finalIdx=to>=others.length?vis.length-1:vis.indexOf(others[to])-(vis.indexOf(others[to])>vis.indexOf(d.id)?1:0);
  if(finalIdx!==vis.indexOf(d.id)){moveWidget(d.id,finalIdx);toast('Moved',dashUndo)}
}
document.addEventListener('pointerup',function(e){wEndDrag(e,false)});
document.addEventListener('pointercancel',function(e){wEndDrag(e,true)});
document.addEventListener('keydown',function(e){
  var g=e.target.closest&&e.target.closest('[data-wgrip]');if(!g||(e.key!=='ArrowUp'&&e.key!=='ArrowDown'))return;
  e.preventDefault();var id=g.closest('[data-wid]').getAttribute('data-wid'),vis=visibleIds();moveWidget(id,vis.indexOf(id)+(e.key==='ArrowUp'?-1:1));
  var ng=$('[data-wid="'+id+'"] [data-wgrip]');if(ng)ng.focus();
});
/* long-press a widget (normal mode) to enter edit mode, like the iPhone Home Screen */
var lp=null,lpSwallow=0;
document.addEventListener('pointerdown',function(e){
  if(ui.dashEdit||ui.tab!=='home'||ui.sheet||e.button>0)return;var w=e.target.closest&&e.target.closest('#screen [data-wid]');if(!w)return;
  lp={x:e.clientX,y:e.clientY,t:setTimeout(function(){lp=null;lpSwallow=Date.now()+800;haptic();enterEdit()},550)};
});
function lpCancel(){if(lp){clearTimeout(lp.t);lp=null}}
document.addEventListener('pointermove',function(e){if(lp&&Math.abs(e.clientX-lp.x)+Math.abs(e.clientY-lp.y)>10)lpCancel()});
document.addEventListener('pointerup',lpCancel);document.addEventListener('pointercancel',lpCancel);window.addEventListener('scroll',lpCancel,{passive:true});
document.addEventListener('click',function(e){if(Date.now()<lpSwallow){e.stopPropagation();e.preventDefault();lpSwallow=0}},true);
document.addEventListener('contextmenu',function(e){if(e.target.closest&&e.target.closest('#screen [data-wid]'))e.preventDefault()});

/* ---------------- sheets: widget settings, add widget, layouts, countdowns ---------------- */
function seg(act,cur,opts,extra){return '<div class="seg" role="group">'+opts.map(function(o){return '<button type="button" data-act="'+act+'" data-v="'+o[0]+'"'+(extra||'')+' aria-pressed="'+(String(cur)===String(o[0]))+'">'+o[1]+'</button>'}).join('')+'</div>'}
function sw(label,id,on){return '<div class="frow"><label for="'+id+'">'+label+'</label><span class="switch"><input type="checkbox" id="'+id+'"'+(on?' checked':'')+'><span></span></span></div>'}
function widgetSheet(id){
  var w=findW(id);if(!w)return;ui.sh={wid:id};var d=wDef(w.kind)||{name:'Widget',sizes:[w.size]};
  openSheet('wset',head(d.name,'Done','',''),false);$('#sheet').insertAdjacentHTML('beforeend','<div class="sheet-body" id="wsBody"></div>');drawWidgetSheet();
}
function drawWidgetSheet(){
  var w=findW(ui.sh.wid),b=$('#wsBody');if(!w||!b)return;var d=wDef(w.kind)||{sizes:[w.size]},vis=visibleIds(),pos=vis.indexOf(w.id),h='';
  if(d.sizes.length>1)h+='<div class="glabel">Size</div>'+seg('ws-size',w.size,d.sizes.map(function(s){return [s,{S:'Small',M:'Medium',L:'Large'}[s]]}));
  var opt='';
  if(w.kind==='greeting')opt=sw('Show the clock','wsClock',wset(w,'clock'))+sw('Show seconds','wsSec',wset(w,'seconds'))+sw('Show my name','wsName',wset(w,'name')!==false);
  if(w.kind==='progress'&&w.size==='L')opt=sw('Show message','wsMsg',wset(w,'msg')!==false)+sw('Show last 7 days','wsWeek',wset(w,'week')!==false);
  if(w.kind==='habits'&&w.size==='L')opt=sw('Only the current routine','wsCur',wset(w,'current'));
  if(w.kind==='water'&&w.size==='M')opt=sw('Show glass dots','wsDots',wset(w,'dots')!==false);
  if(opt)h+='<div class="glabel">Show</div><div class="group">'+opt+'</div>';
  if(w.kind==='tasks')h+='<div class="glabel">Tasks shown</div>'+seg('ws-count',wset(w,'count'),[[3,'3'],[5,'5'],[8,'8']])+'<div class="glabel">Which tasks</div>'+seg('ws-scope',wset(w,'scope'),[['all','All open, due first'],['today','Due today + overdue']]);
  if(w.kind==='comingup')h+='<div class="glabel">Look ahead</div>'+seg('ws-days',wset(w,'days'),[[3,'3 days'],[7,'7 days'],[14,'14 days']]);
  if(w.kind==='countdown'){var cs=state.countdowns||[];
    h+='<div class="glabel">Countdown</div><div class="group">'+cs.map(function(c){return '<button class="frow" style="width:100%;text-align:left" data-act="ws-cd" data-cid="'+esc(c.id)+'">'+tile('star',COLORS.indexOf(c.color)>=0?c.color:'peach','sm')+'<span class="lbl">'+esc(c.title)+'<span class="row-sub">'+esc(fmtDay(c.date))+'</span></span>'+(wset(w,'cd')===c.id?'<span class="ok">✓</span>':'')+'</button>'}).join('')+
      '<button class="frow addrow" style="width:100%;text-align:left" data-act="cd-new" data-wid="'+esc(w.id)+'"><span class="tile sm">'+I.plus+'</span><span class="lbl">New countdown</span></button></div>'+
      '<div class="group">'+sw('Show hours on the last days','wsHours',wset(w,'hours'))+'</div>';}
  h+='<div class="glabel">Color</div><div class="group"><div class="swatches">'+W_COLORS.map(function(c){return '<button type="button" class="sw'+(c==='theme'?' theme-sw':'')+'" data-act="ws-color" data-v="'+c+'" aria-pressed="'+((w.color||'theme')===c)+'" aria-label="'+(c==='theme'?'Theme color':c)+'" style="'+(c==='theme'?'background:var(--card)':'background:var(--p-'+c+');color:var(--i-'+c+')')+'">'+(c==='theme'?'A':'')+'</button>'}).join('')+'</div></div>'+
    '<div class="glabel">Position</div><div class="group"><div class="frow"><span class="lbl">'+(pos+1)+' of '+vis.length+'</span><span style="display:flex;gap:8px"><button class="chip" data-act="ws-up"'+(pos<=0?' disabled':'')+'>Move up</button><button class="chip" data-act="ws-down"'+(pos>=vis.length-1?' disabled':'')+'>Move down</button></span></div></div>'+
    '<button class="danger-btn" data-act="ws-hide">Hide widget</button><p class="ghint">Hidden widgets keep their settings. Bring them back from Add widget.</p>';
  b.innerHTML=h;
}
function setWS(k,v){var w=findW(ui.sh.wid);if(!w)return;dashChange('Widget updated',function(){w.settings=w.settings||{};w.settings[k]=v},true);drawWidgetSheet()}
function addSheet(){
  ui.sh={};var L=activeLayout();
  var rows=Object.keys(WIDGETS).map(function(k){var d=WIDGETS[k],hid=L.widgets.filter(function(w){return w.kind===k&&w.hidden})[0],shown=L.widgets.some(function(w){return w.kind===k&&!w.hidden});
    var act=hid?'<button class="textbtn" data-act="dw-show" data-wid="'+esc(hid.id)+'">Show</button>':(shown&&!d.multi)?'<span class="row-sub">On Home</span>':'<button class="textbtn" data-act="dw-addkind" data-k="'+k+'">Add</button>';
    return '<div class="frow"><span class="lbl">'+esc(d.name)+'<span class="row-sub">'+esc(d.desc)+' · '+d.sizes.join('/')+'</span></span>'+act+'</div>'}).join('');
  openSheet('wadd',head('Add widget','Done','','')+'<div class="sheet-body"><div class="group">'+rows+'</div><p class="ghint">Goals, focus sessions and calendar events get their own widgets when those parts of Daybook arrive.</p></div>',true);
}
function newLayoutSheet(){
  ui.sh={};
  openSheet('lnew',head('New layout','Cancel','','')+'<div class="sheet-body"><div class="glabel">Start from</div><div class="group">'+
    '<button class="frow" style="width:100%;text-align:left" data-act="dl-create" data-from="copy"><span class="lbl">A copy of “'+esc(activeLayout().name)+'”<span class="row-sub">Everything as it is now</span></span><span class="chev">'+I.chev+'</span></button>'+
    BUILTIN_LAYOUTS.map(function(b){return '<button class="frow" style="width:100%;text-align:left" data-act="dl-create" data-from="'+b.id+'"><span class="lbl">'+esc(b.name)+'<span class="row-sub">'+esc(b.desc)+' · '+b.widgets.map(function(x){return WIDGETS[x[0]].name}).join(', ')+'</span></span><span class="chev">'+I.chev+'</span></button>'}).join('')+
    '</div></div>',true);
}
function uniqueName(n){var names=state.layouts.map(function(l){return l.name});if(names.indexOf(n)<0)return n;for(var i=2;;i++)if(names.indexOf(n+' '+i)<0)return n+' '+i}
function layoutMenu(){
  var L=activeLayout();ui.sh={};
  openSheet('lmenu',head('Layout','Done','','')+'<div class="sheet-body">'+
    '<div class="glabel">Name</div><div class="group"><div class="frow"><label class="sr" for="lName">Layout name</label><input type="text" id="lName" value="'+esc(L.name)+'" maxlength="24"></div></div>'+
    '<div class="group"><button class="frow" style="width:100%;text-align:left" data-act="dl-dup"><span class="lbl">Duplicate</span></button>'+
    (L.base&&builtin(L.base)?'<button class="frow" style="width:100%;text-align:left" data-act="dl-reset"><span class="lbl">Reset to the original '+esc(builtin(L.base).name)+' layout</span></button>':'')+'</div>'+
    (state.layouts.length>1?'<button class="danger-btn" data-act="dl-delete" id="dlDel">Delete “'+esc(L.name)+'”</button><p class="ghint">Deleting asks you to confirm, and you can Undo it.</p>':'<p class="ghint">This is your only layout, so it can’t be deleted.</p>')+
    '</div>',true);
}
function countdownSheet(cid,forWid){
  var c=cid?cdById(cid):null;ui.sh={cid:c?c.id:null,forWid:forWid||null,color:c?c.color:'peach'};
  openSheet('cd',head(c?'Countdown':'New countdown','Cancel',c?'Save':'Add','cd-save',!c)+'<div class="sheet-body">'+
    '<div class="group"><div class="frow"><label class="sr" for="cdTitle">Title</label><input type="text" id="cdTitle" class="big-input" placeholder="What are you counting down to?" maxlength="40" value="'+esc(c?c.title:'')+'"></div></div>'+
    '<div class="group"><div class="frow"><label for="cdDate">Date</label><input type="date" id="cdDate" value="'+esc(c?c.date:ymd(addDays(new Date(),7)))+'"></div>'+
    '<div class="frow"><label for="cdTime">Time (optional)</label><input type="time" id="cdTime" value="'+esc(c?c.time||'':'')+'"></div></div>'+
    '<div class="glabel">Color</div><div class="group"><div class="swatches" id="cdCols"></div></div>'+
    (c?'<button class="danger-btn" data-act="cd-delete">Delete countdown</button><p class="ghint">Widgets showing it will ask you to choose another one.</p>':'')+'</div>');
  drawCdColors();
}
function drawCdColors(){var b=$('#cdCols');if(b)b.innerHTML=COLORS.map(function(c){return '<button type="button" class="sw c-'+c+'" data-act="cd-color" data-c="'+c+'" aria-pressed="'+(ui.sh.color===c)+'" aria-label="'+c+'" style="color:var(--i-'+c+')">'+I.checkPlain+'</button>'}).join('')}
function saveCountdown(){
  var t=$('#cdTitle').value.trim(),d=$('#cdDate').value,tm=$('#cdTime').value;if(!t||!d){toast('Add a title and a date');return}
  var sh=ui.sh;
  dashChange(sh.cid?'Countdown saved':'Countdown added',function(){
    if(sh.cid){var c=cdById(sh.cid);c.title=t;c.date=d;c.time=tm;c.color=sh.color}
    else{var nc={id:'c'+uid(),title:t,date:d,time:tm,color:sh.color};state.countdowns.push(nc);if(sh.forWid){var w=findW(sh.forWid);if(w){w.settings=w.settings||{};w.settings.cd=nc.id}}}
  });
  closeSheet();
}
/* ---------------- live clock (only the clock text updates; paused in the background) ---------------- */
setInterval(function(){if(document.hidden)return;$$('[data-clock]').forEach(function(el){var t=clockText(el.getAttribute('data-clock')==='s');if(el.textContent!==t)el.textContent=t})},1000);

/* ---------------- actions ---------------- */
function dashAction(a,el){
  var wid=el.closest('[data-wid]')?el.closest('[data-wid]').getAttribute('data-wid'):el.getAttribute('data-wid');
  switch(a){
    case 'dash-edit':if(ui.sheet)closeSheet();enterEdit();return true;
    case 'dash-done':exitEdit();return true;
    case 'dash-undo':dashUndo();return true;
    case 'dw-size':cycleSize(wid);return true;
    case 'dw-hide':hideWidget(wid);return true;
    case 'dw-settings':widgetSheet(wid);return true;
    case 'dw-add':addSheet();return true;
    case 'dw-show':{var w0=findW(el.getAttribute('data-wid'));dashChange((wDef(w0.kind)||{}).name+' shown',function(){w0.hidden=false;var L=activeLayout();L.widgets.splice(L.widgets.indexOf(w0),1);var vis=L.widgets.filter(function(w){return !w.hidden});L.widgets.splice(vis.length,0,w0)});closeSheet();return true}
    case 'dw-addkind':{var k=el.getAttribute('data-k'),d=WIDGETS[k];dashChange(d.name+' added',function(){var L=activeLayout(),nw=widgetFrom([k,d.sizes[d.sizes.length>1&&k!=='countdown'?1:0]]),vis=L.widgets.filter(function(w){return !w.hidden});L.widgets.splice(vis.length,0,nw)});closeSheet();setTimeout(function(){window.scrollTo({top:document.body.scrollHeight,behavior:reduced()?'auto':'smooth'})},380);return true}
    case 'ws-size':{var w1=findW(ui.sh.wid);dashChange('Size changed',function(){w1.size=el.getAttribute('data-v')},true);drawWidgetSheet();return true}
    case 'ws-count':setWS('count',+el.getAttribute('data-v'));return true;
    case 'ws-scope':setWS('scope',el.getAttribute('data-v'));return true;
    case 'ws-days':setWS('days',+el.getAttribute('data-v'));return true;
    case 'ws-cd':setWS('cd',el.getAttribute('data-cid'));return true;
    case 'ws-color':{var w2=findW(ui.sh.wid);dashChange('Color changed',function(){w2.color=el.getAttribute('data-v')},true);drawWidgetSheet();return true}
    case 'ws-up':case 'ws-down':{var vis=visibleIds();moveWidget(ui.sh.wid,vis.indexOf(ui.sh.wid)+(a==='ws-up'?-1:1));drawWidgetSheet();return true}
    case 'ws-hide':{var id=ui.sh.wid;closeSheet();hideWidget(id);return true}
    case 'dl-switch':{var lid=el.getAttribute('data-lid');dashChange('Switched layout',function(){state.settings.dashboard.activeLayoutId=lid},true);return true}
    case 'dl-new':newLayoutSheet();return true;
    case 'dl-create':{var from=el.getAttribute('data-from');dashChange('Layout created',function(){
        var nl=from==='copy'?JSON.parse(JSON.stringify(activeLayout())):layoutFromBuiltin(from);
        if(from==='copy'){nl.id='L'+uid();nl.widgets.forEach(function(w){w.id='w'+uid()});nl.name=uniqueName(nl.name)}else nl.name=uniqueName(nl.name);
        state.layouts.push(nl);state.settings.dashboard.activeLayoutId=nl.id});closeSheet();return true}
    case 'dl-menu':layoutMenu();return true;
    case 'dl-dup':closeSheet();dashChange('Layout duplicated',function(){var nl=JSON.parse(JSON.stringify(activeLayout()));nl.id='L'+uid();nl.widgets.forEach(function(w){w.id='w'+uid()});nl.name=uniqueName(nl.name);state.layouts.push(nl);state.settings.dashboard.activeLayoutId=nl.id});return true;
    case 'dl-reset':{if(ui.sheet)closeSheet();var L1=activeLayout();if(!L1.base||!builtin(L1.base))return true;dashChange('Reset to the original layout',function(){L1.widgets=builtin(L1.base).widgets.map(widgetFrom)});return true}
    case 'dl-classic':dashChange('Classic layout restored',function(){
        var c=state.layouts.filter(function(l){return l.base==='classic'})[0];
        if(c)c.widgets=builtin('classic').widgets.map(widgetFrom);else{c=layoutFromBuiltin('classic');c.name=uniqueName('Classic');state.layouts.push(c)}
        state.settings.dashboard.activeLayoutId=c.id});return true;
    case 'dl-delete':{
      if(!el.classList.contains('confirm')){el.classList.add('confirm');el.textContent='Tap again to delete “'+activeLayout().name+'”';setTimeout(function(){if(el.isConnected){el.classList.remove('confirm');el.textContent='Delete “'+activeLayout().name+'”'}},4000);return true}
      if(state.layouts.length<2)return true;var gone=activeLayout();closeSheet();
      dashChange('Deleted “'+gone.name+'”',function(){state.layouts.splice(state.layouts.indexOf(gone),1);state.settings.dashboard.activeLayoutId=state.layouts[0].id});return true}
    case 'cd-pick':widgetSheet(el.getAttribute('data-wid'));return true;
    case 'cd-new':countdownSheet(null,el.getAttribute('data-wid'));return true;
    case 'cd-edit':if(ui.dashEdit)return true;countdownSheet(el.getAttribute('data-cid'));return true;
    case 'cd-save':saveCountdown();return true;
    case 'cd-color':ui.sh.color=el.getAttribute('data-c');drawCdColors();return true;
    case 'cd-delete':{var cid=ui.sh.cid,c0=cdById(cid);closeSheet();dashChange('Deleted “'+(c0?c0.title:'countdown')+'”',function(){state.countdowns=state.countdowns.filter(function(c){return c.id!==cid})});return true}
    case 'goto-period':ui.hPeriod=el.getAttribute('data-period');setTab('habits');return true;
  }
  return false;
}
function dashInput(e){
  var id=e.target.id;
  if(id==='cdTitle'){var b=$('[data-act="cd-save"]');if(b)b.disabled=!e.target.value.trim();return true}
  return false;
}
function dashChangeEvt(e){
  var m={wsClock:'clock',wsSec:'seconds',wsName:'name',wsMsg:'msg',wsWeek:'week',wsCur:'current',wsDots:'dots',wsHours:'hours'}[e.target.id];
  if(m){setWS(m,e.target.checked);return true}
  if(e.target.id==='lName'){var v=e.target.value.trim(),L=activeLayout();if(v&&L.name!==v)dashChange('Renamed',function(){L.name=v.slice(0,24)},true);return true}
  return false;
}
