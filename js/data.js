/* Daybook: Starter data, loading the saved state and upgrading old saved shapes (migrate).
   Plain script (not a module): all js/*.js files share one scope and load in the order listed in index.html. */
'use strict';

/* ================= data ================= */
function seed(){
  var R=[
    ['wake','Wake up','morning','sunrise','yellow'],['bed','Make bed','morning','bed','lilac'],
    ['brushAm','Brush teeth','morning','toothbrush','blue','07:15'],['faceAm','Wash face','morning','face','teal','07:30'],
    ['skinAm','Skincare','morning','bottle','pink'],['showerAm','Shower','morning','shower','blue'],
    ['dress','Get dressed','morning','shirt','peach'],['waterAm','Drink water','morning','drop','teal'],
    ['breakfast','Eat breakfast','morning','bowl','yellow'],
    ['waterPm','Drink water','afternoon','drop','teal'],['lunch','Eat lunch','afternoon','utensils','peach'],
    ['outside','Go outside','afternoon','tree','green'],['exercise','Exercise or stretch','afternoon','dumbbell','green'],
    ['read','Read','afternoon','book','lilac'],['tidy','Tidy room','afternoon','broom','yellow'],
    ['showerPm','Shower','evening','shower','blue','',true],['facePm','Wash face','evening','face','teal'],
    ['skinPm','Skincare','evening','bottle','pink'],['brushPm','Brush teeth','evening','toothbrush','blue','21:30'],
    ['clothes','Prepare for tomorrow','evening','hanger','peach'],['clean','Clean room','evening','sparkle','yellow'],
    ['readBed','Read before bed','evening','moonbook','lilac']
  ];
  var habits=R.map(function(r){return {id:r[0],name:r[1],period:r[2],icon:r[3],color:r[4],time:r[5]||'',remind:!!r[5],optional:!!r[6]}});
  return {
    v:2,
    settings:{name:'',accent:'blue',motion:'full',themeId:'original',waterGoal:8,glassOz:8,streakGoal:80,
      water:{remind:true,start:'10:00',end:'20:00',every:2},
      push:{url:'',connected:false,device:''}},
    habits:habits,
    reminders:[
      {id:'rMorning',title:'Good morning!',body:'Time to start your morning routine.',time:'07:00',enabled:true,kind:'routine',period:'morning'},
      {id:'rWater',title:'Drink water',body:'Start the day with a glass of water.',time:'08:00',enabled:true,kind:'water'},
      {id:'rAfternoon',title:'Afternoon check-in',body:'Lunch, fresh air and a little movement.',time:'12:30',enabled:false,kind:'routine',period:'afternoon'},
      {id:'rEvening',title:'Start your evening routine',body:'Your evening routine is ready when you are.',time:'21:00',enabled:true,kind:'routine',period:'evening'}
    ],
    tasks:[],
    folders:['Personal','School','Ideas'],
    notes:[{id:uid(),title:'Welcome to Daybook',body:'Check off habits on Home or in Habits. Daybook resets them at midnight and keeps your history.\n\nSet reminder times in Settings › Reminders.\n\nBack up your data from Settings › Backup.',folder:'Personal',pinned:false,created:Date.now(),updated:Date.now()}],
    log:{}
  };
}
var state=null,bootSavedAt=0;
function valid(s){return s&&s.settings&&Array.isArray(s.habits)&&Array.isArray(s.tasks)&&Array.isArray(s.notes)&&s.log&&typeof s.log==='object'}
/* Called first thing in boot.js, once every file has loaded (migrate() uses look.js). */
function loadInitialState(){
  try{var raw=localStorage.getItem(KEY);state=raw?JSON.parse(raw):null}catch(e){state=null}
  try{var fb=JSON.parse(localStorage.getItem(FALLBACK_KEY)||'null');if(valid(fb)&&(!valid(state)||(fb.savedAt||0)>(state.savedAt||0)))state=fb}catch(e){}
  bootSavedAt=valid(state)?(state.savedAt||0):0;
  if(!valid(state))state=seed();
  migrate();
}
function migrate(){
  var s=state.settings;
  if(!Array.isArray(state.folders))state.folders=['Personal','School','Ideas'];
  if(!Array.isArray(state.reminders))state.reminders=seed().reminders;
  if(!s.water)s.water={remind:true,start:'10:00',end:'20:00',every:2};
  if(!s.push)s.push={url:'',connected:false,device:''};
  if(!s.push.device)s.push.device=uid()+uid()+uid();
  if(!s.streakGoal)s.streakGoal=80;
  if(!s.look||typeof s.look!=='object'){s.look=L0({accent:ACCENTS[s.accent]||ACCENTS.blue});s.themeId=(s.accent&&s.accent!=='blue')?'custom':'original'}
  else s.look=L0(s.look);
  if(!Array.isArray(s.themes))s.themes=[];
  if(['full','reduced','off'].indexOf(s.motion)<0)s.motion='full';
  if(!s.icon)s.icon='original';
  state.habits.forEach(function(h){if(h.remind==null)h.remind=false;if(h.time==null)h.time=''});
  state.tasks.forEach(function(t){if(t.time==null)t.time='';if(t.remind==null)t.remind=false});
  ensureDashboard();
}

