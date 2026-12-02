/* Daybook: Drag-to-reorder and all tap/typing handlers.
   Plain script (not a module): all js/*.js files share one scope and load in the order listed in index.html. */
'use strict';

/* ================= drag to reorder ================= */
var drag=null;
document.addEventListener('pointerdown',function(e){
  var g=e.target.closest('[data-grip]');if(!g)return;
  var row=g.closest('.hrow'),list=row.parentNode;e.preventDefault();
  var rows=$$('.hrow',list),h=row.getBoundingClientRect().height;
  drag={row:row,rows:rows,start:e.clientY,idx:rows.indexOf(row),to:rows.indexOf(row),h:h,id:e.pointerId};
  row.classList.add('dragging');rows.forEach(function(r){if(r!==row)r.classList.add('shift')});
  try{g.setPointerCapture(e.pointerId)}catch(err){}
});
document.addEventListener('pointermove',function(e){
  if(!drag||e.pointerId!==drag.id)return;
  var dy=e.clientY-drag.start;drag.row.style.transform='translateY('+dy+'px)';
  var to=Math.max(0,Math.min(drag.rows.length-1,drag.idx+Math.round(dy/drag.h)));drag.to=to;
  drag.rows.forEach(function(r,i){if(r===drag.row)return;var s=0;if(drag.idx<to&&i>drag.idx&&i<=to)s=-drag.h;if(drag.idx>to&&i<drag.idx&&i>=to)s=drag.h;r.style.transform=s?'translateY('+s+'px)':''});
});
function endDrag(e){
  if(!drag||(e&&e.pointerId!==drag.id))return;
  var d=drag;drag=null;
  if(d.to!==d.idx)moveHabit(d.row.getAttribute('data-hid'),d.to-d.idx);else renderAll();
}
document.addEventListener('pointerup',endDrag);document.addEventListener('pointercancel',endDrag);
function moveHabit(id,delta){
  var h=state.habits.filter(function(x){return x.id===id})[0];if(!h)return;
  var same=periodHabits(h.period),i=same.indexOf(h),j=Math.max(0,Math.min(same.length-1,i+delta));if(i===j){renderAll();return}
  same.splice(i,1);same.splice(j,0,h);
  var others=state.habits.filter(function(x){return x.period!==h.period});
  var order=[];PERIODS.forEach(function(p){order=order.concat(p.k===h.period?same:others.filter(function(x){return x.period===p.k}))});
  state.habits=order;persist('core');haptic();renderAll();
  var g=$('[data-hid="'+id+'"] [data-grip]');if(g)g.focus();
}

/* ================= events ================= */
document.addEventListener('click',function(e){
  var el=e.target.closest('[data-act]');if(!el)return;
  var a=el.getAttribute('data-act');
  var hid=(el.closest('[data-hid]')||{}).getAttribute?el.closest('[data-hid]').getAttribute('data-hid'):null;
  var tid=el.closest('[data-tid]')?el.closest('[data-tid]').getAttribute('data-tid'):null;
  if(dashAction(a,el))return;
  switch(a){
    case 'tab':if(ui.sheet)closeSheet();setTab(el.getAttribute('data-tab'));break;
    case 'settings':settingsSheet();break;
    case 'close-sheet':if(ui.sheet==='settings')saveSettingsInputs();closeSheet();renderAll();break;
    case 'undo':{var u=toast.undo;$('#toast').classList.remove('show');toast.undo=null;if(u)u();break;}
    case 'banner':{$('#banner').classList.remove('show');var bt2=el.getAttribute('data-tab');if(bt2)setTab(bt2);break;}
    /* habits */
    case 'habit-toggle':if(!$('#hlist.edit')||!el.closest('#hlist'))toggleHabit(hid,el);break;
    case 'toggle-routine':{var p=el.getAttribute('data-period');
      if(ui.open[p]){var rl=$('.rlist',el.closest('.routine'));var shut=function(){ui.open[p]=false;renderAll()};
        if(rl&&motion()!=='off'){el.setAttribute('aria-expanded','false');el.closest('.routine').classList.add('shutting');rl.classList.add('closing');setTimeout(shut,190)}else shut()}
      else{ui.open[p]=true;ui.justOpened=p;renderAll()}break;}
    case 'hperiod':ui.hPeriod=el.getAttribute('data-period');renderAll();break;
    case 'habit-editmode':ui.edit=!ui.edit;renderAll();break;
    case 'habit-new':habitSheet(null,el.getAttribute('data-period'));break;
    case 'habit-edit':habitSheet(hid);break;
    case 'habit-delete':deleteHabit(hid);break;
    case 'habit-delete-sheet':{var id2=ui.sh&&ui.sh.id;closeSheet();if(id2)deleteHabit(id2);break;}
    case 'habit-save':saveHabit();break;
    case 'sh-period':ui.sh.period=el.getAttribute('data-period');$$('#hPer button').forEach(function(b){b.setAttribute('aria-pressed',b===el)});previewHabit();break;
    case 'sh-icon':ui.sh.icon=el.getAttribute('data-k');drawHabitPickers();break;
    case 'sh-color':ui.sh.color=el.getAttribute('data-c');drawHabitPickers();break;
    case 'goto-routine':closeSheet();ui.hPeriod=el.getAttribute('data-period');ui.edit=true;setTab('habits');renderAll();break;
    /* water */
    case 'water-add':addWater(1);if(ui.sheet==='water')refreshWaterSheet();break;
    case 'water-sub':addWater(-1);if(ui.sheet==='water')refreshWaterSheet();break;
    case 'water-sheet':if(ui.sheet)closeSheet();setTimeout(waterSheet,ui.sheet?360:0);break;
    case 'wgoal':state.settings.waterGoal=Math.max(1,Math.min(20,state.settings.waterGoal+ +el.getAttribute('data-d')));persist('core');refreshWaterSheet();renderAll();break;
    case 'wsize':state.settings.glassOz=+el.getAttribute('data-z');persist('core');refreshWaterSheet();renderAll();break;
    /* tasks */
    case 'task-toggle':{var t=state.tasks.filter(function(x){return x.id===tid})[0];if(!t)break;t.done=!t.done;t.doneAt=t.done?Date.now():0;persist('tasks');
      if(t.done){haptic();var row=el.closest('.row');var c=$('.ck',row);if(c){c.classList.add('on','pop');burst(c,8)}
        var m0=motion();if(row&&m0!=='off')row.classList.add('strike',ui.tFilter==='done'&&ui.tab==='tasks'?'flash':'leave');setTimeout(renderAll,m0==='full'?680:m0==='reduced'?520:200);toast('Completed “'+t.title+'”',function(){t.done=false;t.doneAt=0;persist('tasks');renderAll()})}else renderAll();break;}
    case 'task-edit':taskSheet(tid);break;
    case 'task-new':taskSheet(null);break;
    case 'task-save':saveTask();break;
    case 'task-delete':{var id3=ui.sh&&ui.sh.id;closeSheet();if(id3)deleteTask(id3);break;}
    case 'sh-pri':ui.sh.pri=el.getAttribute('data-p');$$('#tPri button').forEach(function(b){b.setAttribute('aria-pressed',b===el)});break;
    case 'sh-cat':ui.sh.cat=el.getAttribute('data-c');$('#tNewCat').value='';drawTaskCats();break;
    case 'due-pick':{var dd=el.getAttribute('data-d');$('#tDue').value=dd===''?'':ymd(addDays(new Date(),+dd));if(dd===''){$('#tTime').value='';$('#tRem').checked=false}break;}
    case 'tfilter':ui.tFilter=el.getAttribute('data-f');renderAll();break;
    case 'tcat':ui.tCat=el.getAttribute('data-c');renderAll();break;
    case 'clear-done':{var removed=state.tasks.filter(function(t){return t.done}),keep=state.tasks.slice();state.tasks=state.tasks.filter(function(t){return !t.done});persist('tasks');renderAll();
      toast('Cleared '+removed.length+' completed',function(){state.tasks=keep;persist('tasks');renderAll()});break;}
    /* notes */
    case 'note-open':noteSheet(el.getAttribute('data-nid'));break;
    case 'note-new':newNote();break;
    case 'note-pin':{var n=state.notes.filter(function(x){return x.id===ui.sh.id})[0];if(!n)break;n.pinned=!n.pinned;persist('notes');el.innerHTML=I.pin+(n.pinned?'Unpin':'Pin');toast(n.pinned?'Pinned':'Unpinned');break;}
    case 'note-delete':deleteNote(ui.sh.id);break;
    case 'nfolder':ui.nFolder=el.getAttribute('data-f');renderAll();break;
    case 'folder-new':folderSheet();break;
    case 'folder-add':{var fi=$('#fNew'),fn=fi.value.trim();if(!fn){fi.focus();break}if(state.folders.indexOf(fn)>=0){toast('You already have that folder');break}state.folders.push(fn);persist('core');fi.value='';$('#fList').innerHTML=folderRows();renderAll();toast('Folder added');break;}
    case 'folder-del':{var f=el.getAttribute('data-f'),fi2=state.folders.indexOf(f);if(fi2<0||state.folders.length<2)break;state.folders.splice(fi2,1);var moved=[];state.notes.forEach(function(n){if(n.folder===f){n.folder=state.folders[0];moved.push(n)}});
      if(ui.nFolder===f)ui.nFolder='all';persist(['core','notes']);$('#fList').innerHTML=folderRows();renderAll();
      toast('Deleted folder “'+f+'”',function(){state.folders.splice(fi2,0,f);moved.forEach(function(n){n.folder=f});persist(['core','notes']);renderAll();if($('#fList'))$('#fList').innerHTML=folderRows()});break;}
    /* settings */
    case 'appearance':saveSettingsInputs();closeSheet();setTimeout(appearanceSheet,360);break;
    case 'ap-theme':{var th=themeById(el.getAttribute('data-id'));if(th){ui.ap.look=L0(cloneLook(th.look));ui.ap.themeId=th.id;apRender()}break;}
    case 'ap-mode':apSet('mode',el.getAttribute('data-v'));break;
    case 'ap-accent':apSet('accent',el.getAttribute('data-v'));break;
    case 'ap-bg':apSet('bg',el.getAttribute('data-v'));break;
    case 'ap-card':apSet('card',el.getAttribute('data-v'));break;
    case 'ap-density':apSet('density',el.getAttribute('data-v'));break;
    case 'ap-font':apSet('font',el.getAttribute('data-v'));break;
    case 'ap-size':apSet('size',el.getAttribute('data-v'));break;
    case 'ap-weight':apSet('weight',el.getAttribute('data-v'));break;
    case 'ap-motion':state.settings.motion=el.getAttribute('data-v');persist('core');applyLook();apRender();DROP.mount();toast('Motion: '+el.textContent);break;
    case 'ap-icon':ui.ap.icon=el.getAttribute('data-v');apRender();var il=$('#iconLink');if(il)il.scrollIntoView({block:'center',behavior:reduced()?'auto':'smooth'});break;
    case 'ap-copylink':{var u=$('#iconLink').textContent;var okc=function(){toast('Link copied. Paste it into Safari.')};
      if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(u).then(okc,function(){selectText($('#iconLink'));toast('Select and copy the link')});else{selectText($('#iconLink'));toast('Select and copy the link')}break;}
    case 'ap-apply':if(apDirty())apApply();break;
    case 'ap-reset':ui.ap.look=L0({});ui.ap.themeId='original';apRender();toast('Original Daybook loaded. Tap Apply to use it.');break;
    case 'ap-save':{var nm=($('#apName').value||'').trim();if(!nm){$('#apName').focus();toast('Give your theme a name');break}
      var id='t'+uid();state.settings.themes.push({id:id,name:nm,look:cloneLook(ui.ap.look)});ui.ap.themeId=id;
      state.settings.look=cloneLook(ui.ap.look);state.settings.themeId=id;persist('core');applyLook();renderAll();apRender();toast('Saved and applied “'+nm+'”');break;}
    case 'ap-update':{var ct=(state.settings.themes||[]).filter(function(t){return t.id===ui.ap.themeId})[0];if(ct){ct.look=cloneLook(ui.ap.look);state.settings.look=cloneLook(ui.ap.look);state.settings.themeId=ct.id;persist('core');applyLook();renderAll();apRender();toast('Updated “'+ct.name+'”')}break;}
    case 'ap-del':{var did=el.getAttribute('data-id'),arr=state.settings.themes,ix=arr.findIndex(function(t){return t.id===did});if(ix<0)break;var gone=arr.splice(ix,1)[0];
      if(state.settings.themeId===did)state.settings.themeId=matchThemeId(state.settings.look,'custom');if(ui.ap.themeId===did)ui.ap.themeId=matchThemeId(ui.ap.look,'custom');
      persist('core');apRender();toast('Deleted “'+gone.name+'”',function(){arr.splice(ix,0,gone);persist('core');if(ui.sheet==='appearance')apRender()});break;}
    case 'drop-tap':haptic();DROP.kick('tap');break;
    case 'accent':state.settings.accent=el.getAttribute('data-k');$$('.accent-sw').forEach(function(b){b.setAttribute('aria-pressed',b===el)});persist('core');applyAccent();break;
    case 'sgoal':state.settings.streakGoal=+el.getAttribute('data-v');el.parentNode.querySelectorAll('button').forEach(function(b){b.setAttribute('aria-pressed',b===el)});persist('core');renderAll();break;
    case 'erase':{
      if(!el.classList.contains('confirm')){el.classList.add('confirm');el.textContent='Tap again to erase everything';setTimeout(function(){if(el.isConnected){el.classList.remove('confirm');el.textContent='Erase all Daybook data'}},4000);break}
      var bk=JSON.stringify(state);state=seed();migrate();lastDay=null;closeSheet();ensureDay();renderAll();eraseStorage().then(function(){persist()});
      toast('All data erased',function(){state=JSON.parse(bk);migrate();lastDay=null;persist();ensureDay();renderAll()});break;}
    case 'backups':if(ui.sheet)closeSheet();setTimeout(backupsSheet,ui.sheet?360:0);break;
    case 'bk-restore':restoreAuto(el.getAttribute('data-id'),el);break;
    case 'hide-install':state.settings.hideInstall=true;persist();renderAll();break;
    case 'reminders':if(ui.sheet)closeSheet();setTimeout(remindersSheet,ui.sheet?360:0);break;
    case 'rem-new':reminderEditor(null);break;
    case 'rem-edit':{var rid=el.getAttribute('data-rid');if(rid.indexOf('h:')===0){closeSheet();setTimeout(function(){habitSheet(rid.slice(2))},360)}else reminderEditor(rid);break;}
    case 'rem-save':saveReminderEditor();break;
    case 'rem-delete':deleteReminder(ui.sh&&ui.sh.id);break;
    case 'rem-back':remindersSheet();break;
    case 're-kind':ui.sh.kind=el.getAttribute('data-k');$$('#reKind button').forEach(function(b){b.setAttribute('aria-pressed',b===el)});$('#rePerRow').hidden=ui.sh.kind!=='routine';break;
    case 'notif-enable':enableNotifications();break;
    case 'push-connect':connectPush();break;
    case 'push-test':testPush();break;
    case 'push-disconnect':disconnectPush();break;
    case 'local-test':localTest();break;
    case 'copy-server':copyServerCode(el);break;
    case 'export':exportBackup();break;
  }
});
document.addEventListener('input',function(e){
  var id=e.target.id;
  if(id==='nSearch'){ui.nQ=e.target.value;var pos=e.target.selectionStart;var html=renderNotes();var tmp=document.createElement('div');tmp.innerHTML=html;$('#nlist').innerHTML=tmp.querySelector('#nlist').innerHTML;return}
  if(id==='hName'||id==='hTime')previewHabit();
  if(id==='tNewCat')drawTaskCats();
  if(id==='tTitle'){var b=$('[data-act="task-save"]');if(b)b.disabled=!e.target.value.trim()}
  if(id==='nTitle'||id==='nBody')noteInput();
  if(id==='sName'){state.settings.name=e.target.value.trim();saveLocal()}
  if(dashInput(e))return;
  if(id==='apRadius'){ui.ap.look.radius=+e.target.value;$('#apRadiusL').textContent=radiusLabel(+e.target.value);ui.ap.themeId=matchThemeId(ui.ap.look,ui.ap.themeId);apPreview()}
  if(id==='apHeading'){ui.ap.look.heading=+e.target.value;$('#apHeadingL').textContent=Math.round(e.target.value*100)+'%';ui.ap.themeId=matchThemeId(ui.ap.look,ui.ap.themeId);apPreview()}
  if(id==='apAccentC'){ui.ap.look.accent=e.target.value;ui.ap.themeId=matchThemeId(ui.ap.look,ui.ap.themeId);apPreview()}
  if(id==='apBgC'){ui.ap.look.bg='custom';ui.ap.look.bgCustom=e.target.value;ui.ap.themeId=matchThemeId(ui.ap.look,ui.ap.themeId);apPreview()}
});
document.addEventListener('change',function(e){
  var id=e.target.id;
  if(id==='hOpt')previewHabit();
  if(id==='nFolder')noteInput();
  if(id==='sName')saveSettingsInputs();
  if(dashChangeEvt(e))return;
  if(id==='apBoldHead')apSet('boldHead',e.target.checked);
  if(id==='apAccentC'||id==='apBgC'||id==='apRadius'||id==='apHeading')apRender();
  if(id==='importFile'&&e.target.files&&e.target.files[0])importBackup(e.target.files[0]);
  if(e.target.closest&&e.target.closest('#remList'))reminderInput(e.target);
  if(/^w(Rem|Start|End|Every)$/.test(id))waterReminderInput();
  if(/^(re|push)/.test(id))reminderEditorInput&&reminderEditorInput(e.target);
});
document.addEventListener('keydown',function(e){
  if(e.key==='Escape'&&!ui.sheet&&ui.dashEdit){exitEdit();return}
  if(e.key==='Escape'&&ui.sheet){if(ui.sheet==='settings')saveSettingsInputs();closeSheet();renderAll();return}
  if(e.key==='Enter'&&(e.target.id==='reTitle'||e.target.id==='pushUrl')){e.preventDefault();var bb=e.target.id==='pushUrl'?$('[data-act="push-connect"]'):$('.sheet-head .r');if(bb&&!bb.disabled)bb.click()}
  var g=e.target.closest&&e.target.closest('[data-grip]');
  if(g&&(e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();moveHabit(g.closest('.hrow').getAttribute('data-hid'),e.key==='ArrowUp'?-1:1)}
  if(e.key==='Enter'&&e.target.id==='apName'){e.preventDefault();$('[data-act="ap-save"]').click()}
  if(e.key==='Enter'&&e.target.id==='fNew'){e.preventDefault();$('[data-act="folder-add"]').click()}
  if(e.key==='Enter'&&(e.target.id==='hName'||e.target.id==='tTitle'||e.target.id==='tNewCat')){e.preventDefault();var b=$('.sheet-head .r');if(b&&!b.disabled)b.click()}
});

