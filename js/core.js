/* Daybook: Helpers (dates, escaping, DOM), icon sets, quotes and constants.
   Plain script (not a module): all js/*.js files share one scope and load in the order listed in index.html. */
'use strict';

/* ================= helpers ================= */
var KEY='daybook-pwa-v1';
var APP_VERSION='1.3.0';
function $(s,r){return (r||document).querySelector(s)}
function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function uid(){return Math.random().toString(36).slice(2,9)}
function pad(n){return n<10?'0'+n:''+n}
function ymd(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function addDays(d,n){var x=new Date(d);x.setDate(x.getDate()+n);return x}
function parseYmd(s){var p=s.split('-');return new Date(+p[0],+p[1]-1,+p[2])}
function today(){return ymd(new Date())}
var MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
var DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function t12(hhmm){if(!hhmm)return '';var p=hhmm.split(':'),h=+p[0];return (h%12||12)+':'+p[1]+(h>=12?' PM':' AM')}
function minToT(m){return pad(Math.floor(m/60))+':'+pad(m%60)}
function nowMin(){var d=new Date();return d.getHours()*60+d.getMinutes()}
function fmtDay(s){
  var k=today();if(s===k)return 'Today';
  if(s===ymd(addDays(new Date(),1)))return 'Tomorrow';
  if(s===ymd(addDays(new Date(),-1)))return 'Yesterday';
  var d=parseYmd(s);return DOW[d.getDay()]+', '+MON[d.getMonth()]+' '+d.getDate();
}
function fmtStamp(ts){var d=new Date(ts),k=ymd(d);return (k===today()?'Today':fmtDay(k))+' at '+t12(pad(d.getHours())+':'+pad(d.getMinutes()))}
function haptic(){try{if(navigator.vibrate)navigator.vibrate(8)}catch(e){}}
function reduced(){return motion()!=='full'}

/* ================= icons ================= */
function svg(inner,sw){return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="'+(sw||1.9)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+inner+'</svg>'}
var I={
  home:svg('<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9v10.5a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1V9"/>'),
  habitsTab:svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.7 2.7L16.2 9.5"/>'),
  tasksTab:svg('<path d="M9.5 6.5h11M9.5 12h11M9.5 17.5h11"/><path d="M3.5 6.2l1.3 1.3 2.2-2.4M3.5 11.7l1.3 1.3 2.2-2.4"/><circle cx="5" cy="17.5" r="1.4"/>'),
  notesTab:svg('<path d="M5 3.5h10l4 4V20a.5.5 0 0 1-.5.5h-13A.5.5 0 0 1 5 20z"/><path d="M15 3.5v4h4M8.5 12h7M8.5 16h5"/>'),
  plus:svg('<path d="M12 5v14M5 12h14"/>',2.4),
  minus:svg('<path d="M5 12h14"/>',2.4),
  gear:svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',1.7),
  chev:svg('<path d="M9 5l7 7-7 7"/>',2.2),
  info:svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.4"/>',1.8),
  check:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.2 4.2L18.5 8"/></svg>',
  checkPlain:svg('<path d="M5.5 12.5l4.2 4.2L18.5 8"/>',3),
  grip:svg('<path d="M4 8h16M4 12h16M4 16h16"/>',1.8),
  search:svg('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',2.1),
  pin:svg('<path d="M9 3h6l-1 6 4 3v1.5H6V12l4-3z"/><path d="M12 13.5V21"/>',1.9),
  trash:svg('<path d="M4 6.5h16M9 6.5V4.5h6v2M6.5 6.5l1 13.5h9l1-13.5M10 10.5v6M14 10.5v6"/>',1.8),
  folder:svg('<path d="M3.5 7a2 2 0 0 1 2-2H10l2 2.5h6.5a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',1.8),
  bell:svg('<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
  compose:svg('<path d="M12 4.5H6a1.5 1.5 0 0 0-1.5 1.5v12A1.5 1.5 0 0 0 6 19.5h12a1.5 1.5 0 0 0 1.5-1.5v-6"/><path d="M17.5 3.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/>',1.9)
};
var H={
  sunrise:svg('<path d="M3 18h18M6 21h12"/><path d="M7 18a5 5 0 0 1 10 0"/><path d="M12 9V3.5M9.5 6 12 3.5 14.5 6M4.2 11.2l1.4 1.4M19.8 11.2l-1.4 1.4"/>'),
  bed:svg('<path d="M3 19V6"/><path d="M3 14h18v5"/><path d="M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="2"/>'),
  toothbrush:svg('<path d="M2.5 16.5h10"/><rect x="12.5" y="13.5" width="9" height="6" rx="2"/><path d="M14.5 13.5V10M17 13.5V9.5M19.5 13.5V10"/>'),
  tooth:svg('<path d="M7 3C4.8 3 3 4.8 3 7.2c0 2.3 1 3.6 1.6 5.6.5 1.8.7 4 1.4 6.1.4 1.2 1.8 1.4 2.4.3.8-1.6 1-4.2 3.6-4.2s2.8 2.6 3.6 4.2c.6 1.1 2 .9 2.4-.3.7-2.1.9-4.3 1.4-6.1.6-2 1.6-3.3 1.6-5.6C21 4.8 19.2 3 17 3c-1.9 0-3 1-5 1S8.9 3 7 3z"/>'),
  face:svg('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1 1.2 2.1 1.8 3.5 1.8s2.5-.6 3.5-1.8"/><path d="M9 9.5v.5M15 9.5v.5"/>'),
  bottle:svg('<path d="M10 2.5h4v3h-4z"/><path d="M9 5.5h6l1.2 3V20a2 2 0 0 1-2 2H9.8a2 2 0 0 1-2-2V8.5z"/><path d="M8 13h8"/>'),
  shower:svg('<path d="M4 21V8a4 4 0 0 1 4-4h1a4 4 0 0 1 4 4"/><path d="M9 8h8"/><path d="M10 12v.5M13 12v.5M16 12v.5M11.5 15.5v.5M14.5 15.5v.5M13 19v.5"/>'),
  shirt:svg('<path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z"/>'),
  drop:svg('<path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z"/><path d="M9 14.5a3 3 0 0 0 3 3"/>'),
  bowl:svg('<path d="M3 12h18a9 9 0 0 1-18 0z"/><path d="M8 8c0-1.5 1-2 1-3.5M12 8c0-1.5 1-2 1-3.5M16 8c0-1.5 1-2 1-3.5"/>'),
  utensils:svg('<path d="M5 3v5a2 2 0 0 0 2 2 2 2 0 0 0 2-2V3M7 3v18"/><path d="M17 21V3c-2.2 1.2-3.5 3.8-3.5 7v3H17"/>'),
  apple:svg('<path d="M12 7.5c-1.5-1-5-1.5-6.5 1.5S5 16.5 7 19.5s3.5 2 5 1.3c1.5.7 3 1.7 5-1.3s3-7.5 1.5-10.5S13.5 6.5 12 7.5z"/><path d="M12 7.5c0-2 1-3.5 3-4.5"/>'),
  tree:svg('<path d="M12 21v-5"/><path d="M12 3 6 11h3l-4 5h14l-4-5h3z"/>'),
  dumbbell:svg('<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>'),
  stretch:svg('<circle cx="12" cy="4.5" r="2"/><path d="M4 8l8 2 8-2"/><path d="M12 10v5l-3 6M12 15l3 6"/>'),
  walk:svg('<circle cx="13" cy="4" r="2"/><path d="M11 21l2-6-2.5-3 1-5 4 3 3 1"/><path d="M10.5 7.5 7 10l-1 4"/><path d="M13 15l3 6"/>'),
  book:svg('<path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 19a2 2 0 0 0 2 2h13v-3"/><path d="M9 7.5h6"/>'),
  moonbook:svg('<path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 19a2 2 0 0 0 2 2h13v-3"/><path d="M14.5 7.2a3 3 0 1 0 2.3 4.3 2.4 2.4 0 0 1-2.3-4.3z"/>'),
  broom:svg('<path d="M20 3l-8 8"/><path d="M12 11c-2-1-5 0-6.5 2L3 21l8-2.5c2-1.5 3-4.5 1-7.5z"/><path d="M7 17.5l2.5-2.5"/>'),
  sparkle:svg('<path d="M11 3l1.8 5.2L18 10l-5.2 1.8L11 17l-1.8-5.2L4 10l5.2-1.8z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>'),
  hanger:svg('<path d="M12 7.5a2 2 0 1 1 2-2"/><path d="M12 7.5v1.2L3.5 15a1.6 1.6 0 0 0 1 2.9h15a1.6 1.6 0 0 0 1-2.9L12 8.7"/>'),
  coffee:svg('<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3v3M12 3v3"/>'),
  pen:svg('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  pill:svg('<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-35 12 12)"/><path d="M9.4 8.4l5.2 7.3"/>'),
  music:svg('<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
  phone:svg('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>'),
  plant:svg('<path d="M7 14h10l-1.2 6.2a1 1 0 0 1-1 .8H9.2a1 1 0 0 1-1-.8z"/><path d="M12 14V8"/><path d="M12 9c0-3 2-5 5-5 0 3-2 5-5 5zM12 11c0-2.5-1.8-4-4.5-4 0 2.5 1.8 4 4.5 4z"/>'),
  heart:svg('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'),
  backpack:svg('<path d="M6 9a6 6 0 0 1 12 0v10.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5z"/><path d="M9.5 3.5h5v2h-5zM9 14h6v4H9z"/>'),
  sun:svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  cloudsun:svg('<path d="M8 3v1.5M3 8h1.5M4.5 4.5l1 1M11.5 4.5l-1 1"/><path d="M5.2 11A3.5 3.5 0 0 1 11.6 9"/><path d="M8.5 20h8.5a4 4 0 0 0 .4-8 5 5 0 0 0-9.4 1.5 3.3 3.3 0 0 0 .5 6.5z"/>'),
  moon:svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/><path d="M17 3v3M15.5 4.5h3"/>'),
  star:svg('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>'),
  flame:svg('<path d="M12 21c-3.9 0-7-2.8-7-6.5 0-3 2-5 3.5-6.5.3 2 1.2 3 2.3 3.5C10.5 8 12 5 15 3c-.5 3 1 5 2.5 6.6A7 7 0 0 1 19 14.5c0 3.7-3.1 6.5-7 6.5z"/>'),
  trophy:svg('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>'),
  target:svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>')
};
var PICK=['sunrise','bed','toothbrush','tooth','face','bottle','shower','shirt','hanger','drop','bowl','utensils','apple','coffee','tree','walk','dumbbell','stretch','book','moonbook','pen','broom','sparkle','backpack','pill','music','phone','plant','heart','star'];
var COLORS=['blue','green','peach','lilac','yellow','pink','teal'];
var ACCENTS={blue:'#2f7bf5',indigo:'#5b5bd6',purple:'#9b59d0',pink:'#e0527c',orange:'#ec8417',green:'#2fa35a',teal:'#1e9eb0'};
var PERIODS=[
  {k:'morning',label:'Morning',icon:'sun',color:'yellow'},
  {k:'afternoon',label:'Afternoon',icon:'cloudsun',color:'blue'},
  {k:'evening',label:'Evening',icon:'moon',color:'lilac'}
];
function per(k){return PERIODS.filter(function(p){return p.k===k})[0]||PERIODS[0]}
function tile(icon,color,size){return '<span class="tile'+(size?' '+size:'')+' c-'+(COLORS.indexOf(color)>=0?color:'blue')+'" aria-hidden="true">'+(H[icon]||H.star)+'</span>'}
function ckHtml(on){return '<span class="ck'+(on?' on':'')+'" aria-hidden="true">'+I.check+'</span>'}
$$('[data-ic]').forEach(function(el){el.innerHTML=I[el.getAttribute('data-ic')]});

var QUOTES=[
  'Small steps still move you forward.','You don’t have to do everything today. Just do the next thing.',
  'A made bed is a tiny promise kept before breakfast.','Progress likes steady days more than perfect ones.',
  'Drink some water. Future you says thanks.','Be proud of the quiet wins nobody else sees.',
  'Momentum starts with one checked box.','Rest is part of the plan, not a break from it.',
  'Ten focused minutes beat an hour of almost.','Good days are built from ordinary habits.',
  'Start small, show up, repeat.','Your routine is a gift you give tomorrow.',
  'Done today is better than perfect someday.','Clear space, clear head.',
  'Every streak started with a day one.','Take care of the basics and the rest gets easier.',
  'You can restart your day at any hour.','A short walk can fix a long afternoon.',
  'Pick one thing. Finish it. Then pick the next.','Tomorrow goes smoother when tonight gets it ready.',
  'Read a page. It still counts.','Energy follows action.','Stretch, breathe, then begin.',
  'Little routines carry you through big days.','Celebrate showing up.',
  'Make the right thing the easy thing.','You’re building something, one day at a time.',
  'Slow progress is still progress.','Finish the day knowing you looked after yourself.',
  'The hardest part is starting. You already know how to do that.','Show up for yourself the way you would for a friend.'
];
var CHEERS=['Nice!','Done.','Look at you go.','One more down.','Keep it rolling.','That’s the way.','Checked.'];

