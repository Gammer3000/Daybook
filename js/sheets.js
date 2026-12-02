/* Daybook: Toasts, banners, celebrations and every bottom sheet (habit, task, note, folder, water, settings).
   Plain script (not a module): all js/*.js files share one scope and load in the order listed in index.html. */
'use strict';

/* ================= feedback ================= */
var tt=null;
function toast(msg,undo){
  var el=$('#toast');el.innerHTML='<span>'+esc(msg)+'</span>'+(undo?'<button data-act="undo">Undo</button>':'');
  toast.undo=undo||null;el.classList.add('show');clearTimeout(tt);tt=setTimeout(function(){el.classList.remove('show');toast.undo=null},undo?5000:2200);
}
var bt=null;
function banner(icon,title,body,color,tab){
  var el=$('#banner');el.innerHTML='<span class="tile c-'+(color||'blue')+'">'+icon+'</span><span><b>'+esc(title)+'</b><span>'+esc(body)+'</span></span>';
  el.setAttribute('data-tab',tab||'');el.classList.add('show');clearTimeout(bt);bt=setTimeout(function(){el.classList.remove('show')},5000);
}
function burst(el,n){
  if(reduced()||!el||!el.getBoundingClientRect)return;
  var r=el.getBoundingClientRect();if(!r.width)return;
  var b=document.createElement('div');b.className='burst';b.style.left=(r.left+r.width/2)+'px';b.style.top=(r.top+r.height/2)+'px';
  var cols=['#7aa2f7','#6cc59a','#f2a46f','#b49af0','#f0c75e','#ef8fb0','#5cc0bf'];
  for(var i=0;i<n;i++){var a=Math.PI*2*i/n+Math.random()*.5,d=20+Math.random()*(n>12?46:20),dot=document.createElement('i');
    dot.style.background=cols[i%cols.length];dot.style.setProperty('--dx',(Math.cos(a)*d).toFixed(1)+'px');dot.style.setProperty('--dy',(Math.sin(a)*d).toFixed(1)+'px');b.appendChild(dot)}
  document.body.appendChild(b);setTimeout(function(){b.remove()},800);
}

/* ================= sheets ================= */
var lastFocus=null;
function openSheet(kind,html,full){
  lastFocus=document.activeElement;ui.sheet=kind;
  var s=$('#sheet');s.className='sheet'+(full?' full':'')+(kind==='note'?' note-editor':'');s.innerHTML='<div class="grabber" aria-hidden="true"></div>'+html;
  $('#backdrop').classList.add('open');
  requestAnimationFrame(function(){s.classList.add('open')});
  document.body.style.overflow='hidden';
}
function closeSheet(){
  var s=$('#sheet');s.classList.remove('open');$('#backdrop').classList.remove('open');document.body.style.overflow='';
  var k=ui.sheet;ui.sheet=null;ui.sh=null;
  setTimeout(function(){if(!ui.sheet)s.innerHTML=''},350);
  if(k==='note'){if(ui.enterNoteNext){ui.enterNote=ui.enterNoteNext;ui.enterNoteNext=null}renderAll()}
  if(k==='appearance')ui.ap=null;
  if(lastFocus&&document.body.contains(lastFocus))try{lastFocus.focus({preventScroll:true})}catch(e){}
}
function head(title,left,right,rightAct,rightDisabled){
  return '<div class="sheet-head"><button class="textbtn l" data-act="close-sheet">'+(left||'Cancel')+'</button><h2 id="sheetTitle">'+esc(title)+'</h2>'+
    (right?'<button class="textbtn r" data-act="'+rightAct+'"'+(rightDisabled?' disabled':'')+'>'+right+'</button>':'<span></span>')+'</div>';
}

/* Habit editor */
function habitSheet(id,period){
  var h=id?state.habits.filter(function(x){return x.id===id})[0]:null;
  ui.sh={id:h?h.id:null,icon:h?h.icon:'star',color:h?h.color:'blue'};
  var p=h?h.period:(period||ui.hPeriod);
  var hist='';
  if(h){for(var i=13;i>=0;i--){var k=ymd(addDays(new Date(),-i)),r=state.log[k],on=i===0?isDone(h):!!(r&&r.h&&r.h[h.id]!=null);hist+='<i class="'+(on?'on':'')+(i===0?' today':'')+'" title="'+k+'"></i>'}}
  var cnt=0;if(h)Object.keys(state.log).forEach(function(k){var r=state.log[k];if(r&&r.h&&r.h[h.id]!=null)cnt++});
  openSheet('habit',head(h?'Edit Habit':'New Habit','Cancel',h?'Save':'Add','habit-save',!h)+
    '<div class="sheet-body">'+
    '<div class="card preview" id="hPrev"></div>'+
    '<div class="group"><div class="frow"><label class="sr" for="hName">Name</label><input type="text" id="hName" class="big-input" placeholder="Habit name" maxlength="50" value="'+esc(h?h.name:'')+'"></div></div>'+
    '<div class="glabel">Routine</div><div class="seg" role="group" aria-label="Routine" id="hPer">'+PERIODS.map(function(x){return '<button type="button" data-act="sh-period" data-period="'+x.k+'" aria-pressed="'+(p===x.k)+'">'+x.label+'</button>'}).join('')+'</div>'+
    '<div class="group">'+
      '<div class="frow"><label for="hTime">Time (optional)</label><input type="time" id="hTime" value="'+esc(h?h.time:'')+'"></div>'+
      '<div class="frow"><label for="hRem">Remind me at this time</label><span class="switch"><input type="checkbox" id="hRem" role="switch"'+(h&&h.remind?' checked':'')+'><span></span></span></div>'+
      '<div class="frow"><label for="hOpt">Optional habit</label><span class="switch"><input type="checkbox" id="hOpt" role="switch"'+(h&&h.optional?' checked':'')+'><span></span></span></div>'+
    '</div><p class="ghint">Optional habits never count against your progress or streak.</p>'+
    '<div class="glabel">Icon</div><div class="group"><div class="icons" id="hIcons"></div></div>'+
    '<div class="glabel">Color</div><div class="group"><div class="swatches" id="hColors"></div></div>'+
    (h?'<div class="glabel">Last 14 days</div><div class="group"><div class="hist">'+hist+'</div></div><p class="ghint">Completed '+cnt+(cnt===1?' time':' times')+' in your history.</p>'+
      '<button class="danger-btn" data-act="habit-delete-sheet">Delete Habit</button><p class="ghint">Deleting removes it from your routines. Past days keep their progress.</p>':'')+
    '</div>',true);
  ui.sh.period=p;drawHabitPickers();
}
function drawHabitPickers(){
  var sh=ui.sh;if(!sh)return;
  $('#hIcons').innerHTML=PICK.map(function(k){return '<button type="button" class="icon-opt c-'+sh.color+'" data-act="sh-icon" data-k="'+k+'" aria-pressed="'+(sh.icon===k)+'" aria-label="'+k+'">'+H[k]+'</button>'}).join('');
  $('#hColors').innerHTML=COLORS.map(function(c){return '<button type="button" class="sw c-'+c+'" data-act="sh-color" data-c="'+c+'" aria-pressed="'+(sh.color===c)+'" aria-label="'+c+'" style="color:var(--i-'+c+')"></button>'}).join('');
  previewHabit();
}
function previewHabit(){
  var sh=ui.sh;if(!sh||!$('#hPrev'))return;
  var n=$('#hName').value.trim(),t=$('#hTime').value;
  $('#hPrev').innerHTML=tile(sh.icon,sh.color,'lg')+'<div><b>'+esc(n||'New habit')+'</b><span class="row-sub">'+esc(per(sh.period).label+' routine'+(t?' · '+t12(t):'')+($('#hOpt').checked?' · optional':''))+'</span></div>';
  var save=$('[data-act="habit-save"]');if(save)save.disabled=!n;
}
function saveHabit(){
  var sh=ui.sh,n=$('#hName').value.trim();if(!n)return;
  var tm=$('#hTime').value,rem=$('#hRem').checked&&!!tm;
  if($('#hRem').checked&&!tm){toast('Pick a time for the reminder');$('#hTime').focus();return}
  var vals={name:n,period:sh.period,time:tm,remind:rem,optional:$('#hOpt').checked,icon:sh.icon,color:sh.color};
  if(sh.id){var h=state.habits.filter(function(x){return x.id===sh.id})[0];if(h){if(h.period!==vals.period){var i=state.habits.indexOf(h);state.habits.splice(i,1);state.habits.push(h)}Object.keys(vals).forEach(function(k){h[k]=vals[k]})}toast('Habit updated')}
  else{vals.id=uid();state.habits.push(vals);ui.hPeriod=vals.period;ui.open[vals.period]=true;toast('Added to your '+per(vals.period).label.toLowerCase()+' routine')}
  syncToday();persist(['core','log']);closeSheet();renderAll();
}
function deleteHabit(id){
  var i=state.habits.findIndex(function(h){return h.id===id});if(i<0)return;
  var h=state.habits.splice(i,1)[0],r=dayRec(),c=r.h[id];delete r.h[id];
  syncToday();persist(['core','log']);renderAll();
  toast('Deleted “'+h.name+'”',function(){state.habits.splice(Math.min(i,state.habits.length),0,h);if(c!=null)dayRec().h[id]=c;syncToday();persist(['core','log']);renderAll()});
}

/* Task editor */
function taskSheet(id){
  var t=id?state.tasks.filter(function(x){return x.id===id})[0]:null;
  ui.sh={id:t?t.id:null,pri:t?t.priority:'medium',cat:t?t.category:(ui.tCat!=='all'?ui.tCat:'School')};
  openSheet('task',head(t?'Edit Task':'New Task','Cancel',t?'Save':'Add','task-save',!t)+
    '<div class="sheet-body">'+
    '<div class="group"><div class="frow"><label class="sr" for="tTitle">Title</label><input type="text" id="tTitle" class="big-input" placeholder="What needs doing?" maxlength="120" value="'+esc(t?t.title:'')+'"></div></div>'+
    '<div class="glabel">Priority</div><div class="seg" role="group" aria-label="Priority" id="tPri">'+[['low','Low'],['medium','Medium'],['high','High']].map(function(p){return '<button type="button" data-act="sh-pri" data-p="'+p[0]+'" aria-pressed="'+(ui.sh.pri===p[0])+'">'+p[1]+'</button>'}).join('')+'</div>'+
    '<div class="group">'+
      '<div class="frow"><label for="tDue">Due date</label><input type="date" id="tDue" value="'+esc(t?t.due:'')+'"></div>'+
      '<div class="frow"><label for="tTime">Time (optional)</label><input type="time" id="tTime" value="'+esc(t?t.time:'')+'"></div>'+
      '<div class="frow"><label for="tRem">Remind me at that time</label><span class="switch"><input type="checkbox" id="tRem" role="switch"'+(t&&t.remind?' checked':'')+'><span></span></span></div>'+
      '<div class="frow"><span class="lbl">Quick pick</span><span style="display:flex;gap:6px"><button type="button" class="chip" style="height:30px;box-shadow:none;background:var(--fill)" data-act="due-pick" data-d="0">Today</button><button type="button" class="chip" style="height:30px;box-shadow:none;background:var(--fill)" data-act="due-pick" data-d="1">Tomorrow</button><button type="button" class="chip" style="height:30px;box-shadow:none;background:var(--fill)" data-act="due-pick" data-d="">None</button></span></div>'+
    '</div>'+
    '<div class="glabel">Category</div><div class="chips" id="tCats" style="margin:0 0 10px;padding:2px 0 4px"></div>'+
    '<div class="group"><div class="frow"><label class="sr" for="tNewCat">New category</label><input type="text" id="tNewCat" placeholder="Or type a new category" maxlength="20"></div></div>'+
    (t?'<button class="danger-btn" data-act="task-delete">Delete Task</button>':'')+
    '</div>');
  drawTaskCats();
}
function drawTaskCats(){
  $('#tCats').innerHTML=categories().map(function(c){return '<button type="button" class="chip" data-act="sh-cat" data-c="'+esc(c)+'" aria-pressed="'+(ui.sh.cat===c&&!$('#tNewCat').value.trim())+'"><i class="cat-dot" style="background:'+catColor(c)+';margin:0"></i>'+esc(c)+'</button>'}).join('');
}
function saveTask(){
  var title=$('#tTitle').value.trim();if(!title)return;
  var cat=$('#tNewCat').value.trim()||ui.sh.cat||'General';
  var due=$('#tDue').value,tm=due?$('#tTime').value:'',rem=$('#tRem').checked;
  if(rem&&!(due&&tm)){toast('Add a due date and time for the reminder');return}
  var vals={title:title,priority:ui.sh.pri,due:due,time:tm,remind:rem&&!!tm,category:cat};
  if(ui.sh.id){var t=state.tasks.filter(function(x){return x.id===ui.sh.id})[0];if(t)Object.keys(vals).forEach(function(k){t[k]=vals[k]});toast('Task updated')}
  else{vals.id=uid();vals.done=false;vals.doneAt=0;state.tasks.unshift(vals);if(ui.tFilter==='done')ui.tFilter='all';toast('Task added')}
  persist('tasks');closeSheet();renderAll();
}
function deleteTask(id){
  var i=state.tasks.findIndex(function(t){return t.id===id});if(i<0)return;
  var t=state.tasks.splice(i,1)[0];persist('tasks');renderAll();
  toast('Task deleted',function(){state.tasks.splice(Math.min(i,state.tasks.length),0,t);persist('tasks');renderAll()});
}

/* Note editor */
function noteSheet(id){
  var n=state.notes.filter(function(x){return x.id===id})[0];if(!n)return;
  ui.sh={id:n.id};
  openSheet('note','<div class="sheet-head"><button class="textbtn l" data-act="close-sheet">'+I.chev.replace('M9 5l7 7-7 7','M15 5l-7 7 7 7')+'</button><h2 id="sheetTitle" class="sr">Note</h2><button class="textbtn r" data-act="close-sheet">Done</button></div>'+
    '<div class="sheet-body">'+
    '<label class="sr" for="nTitle">Title</label><input class="note-title" id="nTitle" placeholder="Title" maxlength="120" value="'+esc(n.title)+'">'+
    '<div class="note-meta"><span id="nMeta">Created '+esc(fmtStamp(n.created))+'</span><label class="sr" for="nFolder">Folder</label><select id="nFolder">'+state.folders.concat(state.folders.indexOf(n.folder)<0&&n.folder?[n.folder]:[]).map(function(f){return '<option'+(f===n.folder?' selected':'')+'>'+esc(f)+'</option>'}).join('')+'</select></div>'+
    '<label class="sr" for="nBody">Note</label><textarea class="note-body" id="nBody" placeholder="Start writing…">'+esc(n.body)+'</textarea>'+
    '<div class="note-tools"><button data-act="note-pin">'+I.pin+(n.pinned?'Unpin':'Pin')+'</button><button class="del" data-act="note-delete">'+I.trash+'Delete</button></div>'+
    '</div>',true);
}
var noteSaveT=null;
function noteInput(){
  var n=state.notes.filter(function(x){return x.id===(ui.sh&&ui.sh.id)})[0];if(!n)return;
  n.title=$('#nTitle').value;n.body=$('#nBody').value;n.folder=$('#nFolder').value;n.updated=Date.now();
  saveLocal();clearTimeout(noteSaveT);noteSaveT=setTimeout(function(){persist('notes')},400);
  $('#nMeta').textContent='Created '+fmtStamp(n.created)+' · Saved';
}
function newNote(){
  var f=ui.nFolder!=='all'&&ui.nFolder!=='pinned'?ui.nFolder:(state.folders[0]||'Notes');
  var n={id:uid(),title:'',body:'',folder:f,pinned:false,created:Date.now(),updated:Date.now()};
  state.notes.unshift(n);persist('notes');ui.enterNoteNext=n.id;noteSheet(n.id);setTimeout(function(){var t=$('#nTitle');if(t)t.focus()},350);
}
function deleteNote(id){
  var i=state.notes.findIndex(function(n){return n.id===id});if(i<0)return;
  ui.enterNoteNext=null;closeSheet();
  var row=$('[data-nid="'+id+'"]');
  var done=function(){var j=state.notes.findIndex(function(n){return n.id===id});if(j<0)return;var n=state.notes.splice(j,1)[0];persist('notes');renderAll();
    toast('Note deleted',function(){state.notes.splice(Math.min(j,state.notes.length),0,n);persist('notes');ui.enterNote=n.id;renderAll()})};
  if(row&&motion()==='full'){row.classList.add('collapse');setTimeout(done,330)}else done();
}
function folderSheet(){
  ui.sh={};
  openSheet('folder',head('Folders','Close','','')+'<div class="sheet-body">'+
    '<div class="group"><div class="frow"><label class="sr" for="fNew">New folder</label><input type="text" id="fNew" placeholder="New folder name" maxlength="24"><button class="textbtn" data-act="folder-add">Add</button></div></div>'+
    '<div class="glabel">Your folders</div><div class="group" id="fList">'+folderRows()+'</div><p class="ghint">Deleting a folder keeps its notes. They move to your first folder.</p></div>');
}
function folderRows(){return state.folders.map(function(f){var c=state.notes.filter(function(n){return n.folder===f}).length;return '<div class="frow">'+'<span class="tile sm c-blue">'+I.folder+'</span><span class="lbl">'+esc(f)+' <span class="row-sub" style="display:inline">'+c+'</span></span>'+(state.folders.length>1?'<button class="info" style="color:var(--danger)" data-act="folder-del" data-f="'+esc(f)+'" aria-label="Delete folder '+esc(f)+'">'+I.trash+'</button>':'')+'</div>'}).join('')}

/* Water sheet */
function waterSheet(){
  ui.sh={};
  openSheet('water',head('Water','Close','','')+'<div class="sheet-body" id="wBody">'+waterBody()+'</div>');
  setTimeout(DROP.mount,30);
}
function waterBody(){
  var s=state.settings,w=dayRec().w||0,g=s.waterGoal,oz=s.glassOz;
  var days=[];for(var i=6;i>=0;i--){var k=ymd(addDays(new Date(),-i)),r=state.log[k];days.push({l:DOW[addDays(new Date(),-i).getDay()].charAt(0),w:i===0?w:(r&&r.w)||0})}
  var mx=Math.max(g,Math.max.apply(null,days.map(function(d){return d.w})));
  return '<div class="card bigdrop"><button class="dropbox" data-act="drop-tap" aria-label="Water drop, tap to splash">'+dropCanvas('sheet',w/g)+'</button><span class="wstage">'+esc(DROP.stageName(Math.min(1,w/g)))+'</span><b class="num">'+w+' of '+g+'</b><span>glasses today · '+(w*oz)+' / '+(g*oz)+' oz</span>'+
    '<div class="wbtn-row"><button class="rbtn" data-act="water-sub" aria-label="Remove a glass"'+(w?'':' disabled')+'>'+I.minus+'</button><button class="addw" data-act="water-add" aria-label="Add a glass">'+I.plus+'</button><span style="width:38px"></span></div></div>'+
    '<div class="glabel" style="margin-top:18px">Last 7 days</div><div class="group"><div class="wchart">'+days.map(function(d){return '<div class="'+(d.w>=g?'met':'')+'"><i style="height:'+Math.round(d.w/mx*100)+'%"></i>'+d.l+'</div>'}).join('')+'</div></div>'+
    '<div class="glabel">History</div><div class="group">'+waterHistory()+'</div>'+
    '<div class="glabel">Goal</div><div class="group">'+
      '<div class="frow"><span class="lbl">Daily goal <b class="num">'+g+'</b> glasses</span><span class="stepper"><button data-act="wgoal" data-d="-1" aria-label="Lower goal">−</button><button data-act="wgoal" data-d="1" aria-label="Raise goal">+</button></span></div>'+
      '<div class="frow"><span class="lbl">Glass size</span><span class="seg" style="margin:0;width:170px">'+[8,12,16].map(function(z){return '<button data-act="wsize" data-z="'+z+'" aria-pressed="'+(oz===z)+'">'+z+' oz</button>'}).join('')+'</span></div>'+
    '</div>';
}

function waterHistory(){
  var g=state.settings.waterGoal,rows='';
  for(var i=0;i<14;i++){var d=addDays(new Date(),-i),k=ymd(d),r=state.log[k],w=(r&&r.w)||0;
    rows+='<div class="whist"><span style="width:96px">'+esc(i===0?'Today':i===1?'Yesterday':DOW[d.getDay()]+' '+MON[d.getMonth()]+' '+d.getDate())+'</span><span class="wb"><i style="width:'+Math.min(100,Math.round(w/g*100))+'%"></i></span><b class="num" style="width:44px;text-align:right">'+w+'</b>'+(w>=g?'<span class="ok" aria-label="goal met">✓</span>':'<span style="width:12px"></span>')+'</div>'}
  return rows;
}

/* Settings */
function settingsSheet(){
  ui.sh={};
  var s=state.settings,r=s.reminders;
  openSheet('settings',head('Settings','Close','','')+'<div class="sheet-body">'+
    '<div class="glabel">Profile</div><div class="group"><div class="frow"><label for="sName">Name</label><input type="text" id="sName" value="'+esc(s.name)+'" maxlength="30" style="text-align:right"></div></div>'+
    '<div class="glabel">Appearance</div><div class="group"><button class="frow" style="width:100%;text-align:left" data-act="appearance">'+tile('sparkle','lilac','sm')+'<span class="lbl">Theme, colors & fonts</span><span class="row-sub" id="apSum">'+esc(themeName(s.look,s.themeId)+' · '+(s.look.mode==='auto'?'Auto':s.look.mode==='dark'?'Dark':'Light'))+'</span><span class="chev">'+I.chev+'</span></button><button class="frow" style="width:100%;text-align:left" data-act="dash-edit"><span class="tile sm c-blue" aria-hidden="true">'+I.home+'</span><span class="lbl">Home screen</span><span class="row-sub">'+esc(activeLayout().name)+'</span><span class="chev">'+I.chev+'</span></button></div>'+
    '<div class="glabel">Habits</div><div class="group">'+
      '<button class="frow" style="width:100%;text-align:left" data-act="goto-routine" data-period="morning">'+tile('sun','yellow','sm')+'<span class="lbl">Morning routine</span><span class="row-sub">'+periodHabits('morning').length+'</span><span class="chev">'+I.chev+'</span></button>'+
      '<button class="frow" style="width:100%;text-align:left" data-act="goto-routine" data-period="afternoon">'+tile('cloudsun','blue','sm')+'<span class="lbl">Afternoon routine</span><span class="row-sub">'+periodHabits('afternoon').length+'</span><span class="chev">'+I.chev+'</span></button>'+
      '<button class="frow" style="width:100%;text-align:left" data-act="goto-routine" data-period="evening">'+tile('moon','lilac','sm')+'<span class="lbl">Evening routine</span><span class="row-sub">'+periodHabits('evening').length+'</span><span class="chev">'+I.chev+'</span></button>'+
      '<div class="frow"><span class="lbl">Streak goal</span><span class="seg" style="margin:0;width:180px">'+[60,80,100].map(function(v){return '<button data-act="sgoal" data-v="'+v+'" aria-pressed="'+(s.streakGoal===v)+'">'+v+'%</button>'}).join('')+'</span></div>'+
    '</div><p class="ghint">A day counts toward your streak once you finish this share of your habits.</p>'+
    '<div class="glabel">Hydration</div><div class="group"><button class="frow" style="width:100%;text-align:left" data-act="water-sheet">'+tile('drop','teal','sm')+'<span class="lbl">Daily goal</span><span class="row-sub">'+s.waterGoal+' glasses · '+s.glassOz+' oz</span><span class="chev">'+I.chev+'</span></button></div>'+
    '<div class="glabel">Reminders</div><div class="group"><button class="frow" style="width:100%;text-align:left" data-act="reminders">'+tile('star','blue','sm')+'<span class="lbl">Reminders</span><span class="row-sub">'+esc(notifSummary())+'</span><span class="chev">'+I.chev+'</span></button></div>'+
    '<div class="glabel">Backup</div><div class="group">'+
      '<button class="frow" style="width:100%;text-align:left" data-act="export">'+tile('star','green','sm')+'<span class="lbl">Export backup</span><span class="chev">'+I.chev+'</span></button>'+
      '<label class="frow" style="width:100%;cursor:pointer" for="importFile">'+tile('star','peach','sm')+'<span class="lbl">Restore from backup</span><span class="chev">'+I.chev+'</span></label>'+
      '<input type="file" id="importFile" accept="application/json,.json" style="display:none">'+
      (store.mode==='v3'?'<button class="frow" style="width:100%;text-align:left" data-act="backups">'+tile('star','blue','sm')+'<span class="lbl">Restore an automatic backup</span><span class="chev">'+I.chev+'</span></button>':'')+
    '</div><p class="ghint">Your data lives on this iPhone. Export a backup now and then and save it to Files or iCloud Drive. Restore it on any device.</p>'+
    '<div class="glabel">Storage</div><div class="group"><div class="frow"><span class="lbl" style="font-size:15px">'+esc(storageText())+'</span></div></div>'+
    '<button class="danger-btn" data-act="erase" id="eraseBtn">Erase all Daybook data</button>'+
    '<p class="sync">Daybook '+APP_VERSION+'</p>'+
    '</div>',true);
}
function selectText(el){try{var r=document.createRange();r.selectNodeContents(el);var sel=getSelection();sel.removeAllRanges();sel.addRange(r)}catch(e){}}
function saveSettingsInputs(){
  var s=state.settings;
  if($('#sName'))s.name=$('#sName').value.trim();
  persist();
}
function storageText(){
  var t=idb?'Saved on this iPhone in IndexedDB':'Saved on this iPhone';
  if(storagePersisted===true)t+=' · protected from automatic cleanup';
  return storageError||t+'.';
}

