/* Daybook: Habit, streak, water, task and note logic; UI state.
   Plain script (not a module): all js/*.js files share one scope and load in the order listed in index.html. */
'use strict';

/* ================= habit logic ================= */
function dayRec(k){
  k=k||today();
  if(!state.log[k])state.log[k]={h:{},n:0,t:required().length,w:0};
  if(!state.log[k].h)state.log[k].h={};
  return state.log[k];
}
function required(){return state.habits.filter(function(h){return !h.optional})}
function isDone(h){var r=state.log[today()];return !!(r&&r.h&&r.h[h.id]!=null)}
function doneAt(h){var r=state.log[today()];return r&&r.h?r.h[h.id]:null}
function doneReq(){return required().filter(isDone).length}
function pctToday(){var t=required().length;return t?doneReq()/t:0}
function allDone(){return required().length>0&&doneReq()===required().length}
function goal(){return (state.settings.streakGoal||80)/100}
function qualifies(r){return !!r&&r.t>0&&r.n/r.t>=goal()-1e-9}
function syncToday(){
  var r=dayRec();r.t=required().length;r.n=doneReq();
  var cut=ymd(addDays(new Date(),-120)),cut2=ymd(addDays(new Date(),-400));
  Object.keys(state.log).forEach(function(k){if(k<cut2)delete state.log[k];else if(k<cut&&state.log[k].h&&Object.keys(state.log[k].h).length)state.log[k].h={}});
}
function streak(){
  var s=0,d=addDays(new Date(),-1);
  while(qualifies(state.log[ymd(d)])){s++;d=addDays(d,-1)}
  if(qualifies(state.log[today()]))s++;
  return s;
}
function best(){
  var b=0,run=0,prev=null;
  Object.keys(state.log).sort().forEach(function(k){
    if(qualifies(state.log[k])){run=(prev&&ymd(addDays(parseYmd(prev),1))===k)?run+1:1;prev=k;b=Math.max(b,run)}else{run=0;prev=null}
  });
  return b;
}
function week(){
  var out=[];
  for(var i=6;i>=0;i--){var d=addDays(new Date(),-i),k=ymd(d),r=state.log[k];
    var p=i===0?pctToday():(r&&r.t?r.n/r.t:0);
    out.push({k:k,l:DOW[d.getDay()].charAt(0),p:p,hit:i===0?qualifies({t:required().length,n:doneReq()}):qualifies(r),today:i===0});}
  return out;
}
function curPeriod(){var h=new Date().getHours();return h<12?'morning':h<17?'afternoon':'evening'}
function periodHabits(k){return state.habits.filter(function(h){return h.period===k})}
function periodStats(k){var l=periodHabits(k).filter(function(h){return !h.optional});return {done:l.filter(isDone).length,total:l.length}}
var lastDay=null;
function ensureDay(){var k=today();if(lastDay!==k){lastDay=k;dayRec(k);syncToday();saveLocal()}}

function toggleHabit(id,el){
  var h=state.habits.filter(function(x){return x.id===id})[0];if(!h)return;
  var r=dayRec(),was=isDone(h),wasAll=allDone(),ps=periodStats(h.period),wasPer=ps.total>0&&ps.done===ps.total;
  if(was)delete r.h[h.id];else r.h[h.id]=nowMin();
  syncToday();persist('log');
  if(!was){
    haptic();
    renderAll();
    var row=$('[data-hid="'+id+'"]');
    if(row){var c=$('.ck',row);if(c){c.classList.add('pop')}row.classList.add('flash');burst(c||row,allDone()&&!wasAll?22:9)}
    var ps2=periodStats(h.period);
    if(!h.optional&&ps2.total&&ps2.done===ps2.total&&!wasPer){var rc=$('.routine[data-period="'+h.period+'"]');if(rc){rc.classList.add('pulse');burst($('.count',rc),12)}}
    if(allDone()&&!wasAll){celebrate();banner(H.trophy,'All habits done!','That’s '+streak()+(streak()===1?' day':' days')+' in a row. Nice work'+(state.settings.name?', '+state.settings.name:'')+'.','green')}
    else if(!h.optional&&ps2.total&&ps2.done===ps2.total&&!wasPer)toast(per(h.period).label+' routine complete. '+doneReq()+' of '+required().length+' habits done.');
    else toast(CHEERS[Math.floor(Math.random()*CHEERS.length)]+' '+doneReq()+' of '+required().length+' done today.');
  }else renderAll();
}
function addWater(n){
  var r=dayRec(),before=r.w||0,g=state.settings.waterGoal;
  r.w=Math.max(0,Math.min(40,before+n));
  persist('log');
  if(n>0){haptic();ui.wNew=true}
  renderAll();refreshWaterSheet();
  if(r.w===before)return;
  var reached=before<g&&r.w>=g;
  DROP.kick(n>0?(reached?'goal':'add'):'remove');
  $$('.water-main b,.bigdrop b.num').forEach(function(x){x.classList.add('bump')});
  if(n>0){$$('.addw').forEach(function(b){b.classList.remove('pop');void b.offsetWidth;b.classList.add('pop')});
    if(reached){burst($('.dropbox')||$('.addw'),18);toast('Water goal reached! '+r.w+' glasses today.')}}
}
function refreshWaterSheet(){var b=$('#wBody');if(ui.sheet==='water'&&b){b.innerHTML=waterBody();DROP.mount()}}
function celebrate(){
  var rg=$('.ring');if(rg){rg.classList.remove('glow');void rg.offsetWidth;rg.classList.add('glow')}
  if(motion()!=='full')return;
  var box=document.createElement('div');box.className='confetti';box.setAttribute('aria-hidden','true');
  var cols=['#7aa2f7','#6cc59a','#f2a46f','#b49af0','#f0c75e','#ef8fb0','#5cc0bf'];
  for(var i=0;i<42;i++){var c=document.createElement('i');c.style.left=(Math.random()*100)+'%';c.style.background=cols[i%cols.length];
    c.style.setProperty('--x',((Math.random()-.5)*120).toFixed(0)+'px');c.style.setProperty('--r',((Math.random()-.5)*900).toFixed(0)+'deg');
    c.style.setProperty('--t',(1.6+Math.random()*1.2).toFixed(2)+'s');c.style.setProperty('--dl',(Math.random()*.35).toFixed(2)+'s');box.appendChild(c)}
  document.body.appendChild(box);setTimeout(function(){box.remove()},3400);
}

/* ================= tasks + notes helpers ================= */
var PRI={high:0,medium:1,low:2};
function taskSort(a,b){return ((a.done?1:0)-(b.done?1:0))||(PRI[a.priority]-PRI[b.priority])||((a.due||'9999').localeCompare(b.due||'9999'))}
function categories(){var s={};state.tasks.forEach(function(t){s[t.category||'General']=1});['School','Personal','Home'].forEach(function(c){s[c]=1});return Object.keys(s).sort()}
var CATCOL=['#2f7bf5','#2fa35a','#ec8417','#9b59d0','#e0527c','#1e9eb0','#a67a05'];
function catColor(c){var cs=categories(),i=cs.indexOf(c);return CATCOL[(i<0?0:i)%CATCOL.length]}
function priMark(p){return p==='high'?'<span class="pri high" aria-label="High priority">!!!</span>':p==='medium'?'<span class="pri" aria-label="Medium priority">!!</span>':''}
function dueLabel(t){if(!t.due)return '';var late=!t.done&&t.due<today();return '<span class="'+(late?'late':'')+'">'+(late?'Overdue · ':'')+esc(fmtDay(t.due))+(t.time?', '+esc(t12(t.time)):'')+(t.remind&&!t.done?' 🔔':'')+'</span>'}
function snippet(n){var s=(n.body||'').replace(/\s+/g,' ').trim();return s||'No additional text'}

/* ================= UI state ================= */
var ui={tab:'home',open:{},hPeriod:curPeriod(),edit:false,tFilter:'all',tCat:'all',nFolder:'all',nQ:'',sheet:null,scroll:{}};
ui.open[curPeriod()]=true;

