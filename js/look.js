/* Daybook: Appearance: themes, colors, typography, motion, the Appearance sheet.
   Plain script (not a module): all js/*.js files share one scope and load in the order listed in index.html. */
'use strict';

/* ================= appearance: themes, colors, typography ================= */
var BGS={warm:['#f6f5f2','#111113'],cool:['#f1f4f9','#0d1117'],paper:['#faf7ef','#16140f'],mint:['#eef6f1','#0c1410'],
  lavender:['#f4f1fb','#13111c'],blush:['#faf1f3','#170f13'],ocean:['#eaf4f8','#0a1419']};
var BGNAMES={warm:'Warm',cool:'Cool',paper:'Paper',mint:'Mint',lavender:'Lavender',blush:'Blush',ocean:'Ocean'};
var ACCENT_SW=['#2f7bf5','#5b5bd6','#8a5cf5','#e0527c','#e5533a','#ec8417','#d4a106','#2fa35a','#0b93b0','#2b2b2e'];
var FONTS={
  system:{name:'Modern',sub:'Clean sans-serif',stack:'-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif'},
  rounded:{name:'Rounded',sub:'Soft and friendly',stack:'ui-rounded,"SF Pro Rounded","Nunito","Varela Round","Arial Rounded MT Bold",-apple-system,BlinkMacSystemFont,sans-serif'},
  minimal:{name:'Minimal',sub:'Light geometric',stack:'"Avenir Next","Avenir","Helvetica Neue","Segoe UI","Montserrat",sans-serif'},
  serif:{name:'Serif',sub:'Classic and calm',stack:'ui-serif,"New York","Iowan Old Style","Charter",Georgia,"Times New Roman",serif'},
  mono:{name:'Mono',sub:'Typewriter style',stack:'ui-monospace,"SF Mono",Menlo,Consolas,"Liberation Mono",monospace'}
};
var ROUND_STACK='ui-rounded,"SF Pro Rounded",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
var SIZES={s:.9,m:1,l:1.12},DENS={compact:.82,comfy:1,spacious:1.18};
var WEIGHTS={light:[300,500,700,600],regular:[400,600,800,750],medium:[500,650,850,780]};
var TILES={blue:['#e7f0fe','#2f6fe0'],green:['#e3f5e9','#2a8a50'],peach:['#fdeee2','#d06a28'],lilac:['#efeafc','#7552c9'],yellow:['#fcf3d6','#a67a05'],pink:['#fce9f0','#c94a77'],teal:['#def3f3','#21817e']};
function L0(o){var b={mode:'light',accent:'#2f7bf5',bg:'warm',bgCustom:'',card:'soft',radius:1,density:'comfy',font:'system',size:'m',heading:1,weight:'regular',boldHead:true};for(var k in o)b[k]=o[k];return b}
var THEMES=[
  {id:'original',name:'Original Daybook',look:L0({})},
  {id:'midnight',name:'Midnight',look:L0({mode:'dark',accent:'#7c8cff',bg:'cool',radius:1.1})},
  {id:'lavender',name:'Lavender',look:L0({accent:'#8a5cf5',bg:'lavender',radius:1.35,font:'rounded',heading:1.05})},
  {id:'ocean',name:'Ocean',look:L0({mode:'auto',accent:'#0b93b0',bg:'ocean',card:'elevated',radius:1.15})},
  {id:'forest',name:'Forest',look:L0({accent:'#2f8a55',bg:'mint',card:'outline',radius:.9,font:'serif',heading:1.05})},
  {id:'minimal',name:'Minimal',look:L0({accent:'#2b2b2e',bg:'paper',card:'outline',radius:.45,density:'compact',font:'minimal',heading:.95,weight:'light',boldHead:false})}
];
var ICON_SET=[['original','Original'],['midnight','Midnight'],['lavender','Lavender'],['ocean','Ocean'],['forest','Forest'],['minimal','Minimal']];
function cloneLook(l){return JSON.parse(JSON.stringify(l))}
function lookKey(l){var n=L0(l);return JSON.stringify([n.mode,n.accent.toLowerCase(),n.bg,n.bg==='custom'?n.bgCustom.toLowerCase():'',n.card,+n.radius,n.density,n.font,n.size,+n.heading,n.weight,!!n.boldHead])}
function allThemes(){return THEMES.concat((state.settings.themes||[]).map(function(t){return {id:t.id,name:t.name,look:t.look,custom:true}}))}
function themeById(id){return allThemes().filter(function(t){return t.id===id})[0]||null}
function themeName(look,id){var t=themeById(id);if(t&&lookKey(t.look)===lookKey(look))return t.name;var m=allThemes().filter(function(t){return lookKey(t.look)===lookKey(look)})[0];return m?m.name:'Custom'}

/* color math (sRGB, WCAG contrast) */
function hx(h){h=String(h||'').replace('#','');if(h.length===3)h=h.replace(/./g,'$&$&');var n=parseInt(h,16);if(!/^[0-9a-f]{6}$/i.test(h))n=0x888888;return [n>>16,n>>8&255,n&255]}
function toHex(c){return '#'+c.map(function(v){v=Math.max(0,Math.min(255,Math.round(v)));return (v<16?'0':'')+v.toString(16)}).join('')}
function mix(a,b,t){var x=hx(a),y=hx(b);return toHex([0,1,2].map(function(i){return x[i]+(y[i]-x[i])*t}))}
function rgba(h,a){var c=hx(h);return 'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')'}
function lum(h){return hx(h).map(function(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)}).reduce(function(s,v,i){return s+v*[.2126,.7152,.0722][i]},0)}
function contrast(a,b){var x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
function toHsl(h){var c=hx(h).map(function(v){return v/255}),mx=Math.max.apply(null,c),mn=Math.min.apply(null,c),l=(mx+mn)/2,s=0,hh=0,d=mx-mn;
  if(d){s=l>.5?d/(2-mx-mn):d/(mx+mn);hh=mx===c[0]?((c[1]-c[2])/d+(c[1]<c[2]?6:0)):mx===c[1]?(c[2]-c[0])/d+2:(c[0]-c[1])/d+4;hh/=6}return [hh,s,l]}
function fromHsl(h,s,l){function f(n){var k=(n+h*12)%12,a=s*Math.min(l,1-l);return 255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))}return toHex([f(0),f(8),f(4)])}
function fitContrast(fg,bgs,min,lighten){var h=toHsl(fg),x=fg;
  for(var i=0;i<40;i++){if(bgs.every(function(b){return contrast(x,b)>=min}))return x;h[2]=Math.max(0,Math.min(1,h[2]+(lighten?.025:-.025)));x=fromHsl(h[0],h[1],h[2])}return x}
function clampBg(h,dark){var c=toHsl(h);return fromHsl(c[0],Math.min(c[1],.45),dark?Math.max(.04,Math.min(.13,c[2]*.2)):Math.max(.9,Math.min(.985,c[2])))}
var mqDark=window.matchMedia?window.matchMedia('(prefers-color-scheme: dark)'):{matches:false};
var mqRM=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
function effDark(mode){return mode==='dark'||(mode==='auto'&&!!mqDark.matches)}
function motion(){var m=state&&state.settings&&state.settings.motion||'full';return m==='full'&&mqRM.matches?'reduced':m}
function computeVars(look,dark){
  var L=L0(look),v={};
  var bg=L.bg==='custom'&&L.bgCustom?clampBg(L.bgCustom,dark):(BGS[L.bg]||BGS.warm)[dark?1:0];
  var card,line;
  if(!dark){
    card='#ffffff';line=mix(bg,'#000000',.12);
    v={'--bg':bg,'--card':card,'--fill':mix(bg,'#000000',.045),'--sep':mix(bg,'#000000',.065),'--text':'#1c1c1e','--muted':'#6a6a70','--faint':'#a1a1a8','--ck':'#c9c9d0',
      '--bar':rgba(bg,.88),'--bar-line':'rgba(0,0,0,.08)','--pop-bg':'rgba(255,255,255,.96)','--sw-off':'#e3e3e8','--outer':mix(bg,'#000000',.04),'--toast':'rgba(28,28,30,.94)',
      '--shadow':'0 1px 2px rgba(20,20,40,.05),0 2px 10px rgba(20,20,40,.04)','--water':'#3a9fe4','--water-soft':'#bfe0f6'};
  }else{
    card=mix(bg,'#ffffff',.075);line=mix(bg,'#ffffff',.18);
    v={'--bg':bg,'--card':card,'--fill':mix(bg,'#ffffff',.13),'--sep':mix(bg,'#ffffff',.15),'--text':'#f2f2f5','--muted':'#a7a7b0','--faint':'#74747d','--ck':'#5a5a63',
      '--bar':rgba(card,.86),'--bar-line':'rgba(255,255,255,.08)','--pop-bg':rgba(mix(bg,'#ffffff',.14),.97),'--sw-off':mix(bg,'#ffffff',.22),'--outer':mix(bg,'#000000',.35),'--toast':'rgba(62,62,68,.97)',
      '--shadow':'0 1px 2px rgba(0,0,0,.45),0 2px 10px rgba(0,0,0,.3)','--water':'#56b4f0','--water-soft':'#1d4560'};
  }
  v['--cshadow']=L.card==='flat'?'none':L.card==='outline'?'0 0 0 1px '+line:L.card==='elevated'?(dark?'0 2px 4px rgba(0,0,0,.5),0 10px 26px rgba(0,0,0,.45)':'0 2px 4px rgba(20,20,40,.06),0 10px 26px rgba(20,20,40,.11)'):v['--shadow'];
  v['--gshadow']=L.card==='outline'?'0 0 0 1px '+line:'none';
  var acc=fitContrast(L.accent,[bg,card],3,dark);
  v['--accent']=acc;v['--accent-soft']=dark?mix(acc,card,.74):mix(acc,'#ffffff',.86);
  v['--on-accent']=contrast('#ffffff',acc)>=3?'#ffffff':'#141416';
  Object.keys(TILES).forEach(function(k){var t=TILES[k];v['--p-'+k]=dark?mix(t[1],card,.78):t[0];v['--i-'+k]=dark?mix(t[1],'#ffffff',.38):t[1]});
  var f=FONTS[L.font]||FONTS.system,w=WEIGHTS[L.weight]||WEIGHTS.regular;
  v['--ui']=f.stack;v['--round']=(L.font==='system'||L.font==='rounded')?ROUND_STACK:f.stack;
  v['--fs']=String(SIZES[L.size]||1);v['--hs']=String(Math.max(.8,Math.min(1.35,+L.heading||1)));
  v['--w-body']=String(w[0]);v['--w-strong']=String(w[1]);v['--w-head']=String(L.boldHead?w[2]:Math.min(w[3],600));v['--w-head2']=String(L.boldHead?w[3]:600);
  v['--rk']=String(Math.max(0,Math.min(1.6,+L.radius)));v['--d']=String(DENS[L.density]||1);
  return v;
}
function setVars(el,v){Object.keys(v).forEach(function(k){el.style.setProperty(k,v[k])})}
var lookSig='';
function applyLook(force){
  var L=state.settings.look,dark=effDark(L.mode),m=motion(),sig=lookKey(L)+m+dark;
  if(sig===lookSig&&!force)return;lookSig=sig;
  var v=computeVars(L,dark),r=document.documentElement;setVars(r,v);
  if(dark)r.setAttribute('data-dark','1');else r.removeAttribute('data-dark');
  r.style.colorScheme=dark?'dark':'light';r.setAttribute('data-motion',m);
  var t=$('meta[name=theme-color]');if(t)t.setAttribute('content',v['--bg']);
  try{localStorage.setItem('daybook-look',JSON.stringify({vars:v,motion:m,dark:dark}))}catch(e){}
  if(window.DROP)DROP.recolor();
}
function onSystemChange(){applyLook();if(ui.sheet==='appearance')apPreview()}
if(mqDark.addEventListener){mqDark.addEventListener('change',onSystemChange);mqRM.addEventListener('change',onSystemChange)}
else if(mqDark.addListener){mqDark.addListener(onSystemChange);mqRM.addListener(onSystemChange)}

/* ---- Appearance sheet: edits a draft, previews it, Apply commits ---- */
function appearanceSheet(){
  var s=state.settings;
  ui.ap={look:cloneLook(s.look),themeId:s.themeId||'original',icon:null};
  ui.sh={};
  openSheet('appearance',head('Appearance','Cancel','','')+
    '<div class="sheet-body" id="apBody">'+
      '<div class="pvwrap"><div class="pvlabel"><span>Preview</span><span id="apNow"></span></div><div class="pvbox"><div class="pv" id="pv" aria-hidden="true">'+
        '<div class="eyebrow">'+esc(new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'}))+'</div><div class="title">'+greeting()+(s.name?', '+esc(s.name):'')+'</div>'+
        '<div class="card"><div class="pvring"><i class="num">62%</i></div><div><b style="font-weight:var(--w-strong)">5 of 8 habits</b><span class="row-sub">Keep going, you’re doing great.</span></div></div>'+
        '<div class="list"><div class="row hrow done">'+tile('toothbrush','blue')+'<span class="row-main"><span class="row-title">Brush teeth</span><span class="when">Done 7:12 AM</span></span>'+ckHtml(true)+'</div>'+
        '<div class="row hrow">'+tile('book','lilac')+'<span class="row-main"><span class="row-title">Read 10 pages</span><span class="when">8:30 PM</span></span>'+ckHtml(false)+'</div></div>'+
        '<div class="pvbtns"><span class="btn">Add task</span><span class="chip" aria-pressed="true">Today</span><span class="chip">Done</span></div>'+
        '<div class="pvtabs"><i></i><i></i><i></i><i></i></div>'+
      '</div></div></div>'+
      '<div id="apCtl"></div>'+
    '</div>'+
    '<div class="applybar"><button class="btn secondary" data-act="ap-reset" style="flex:1">Reset</button><button class="btn" data-act="ap-apply" id="apApply" style="flex:2">Apply</button></div>',true);
  apRender();
}
function apDirty(){return lookKey(ui.ap.look)!==lookKey(state.settings.look)}
function apPreview(){
  if(!ui.ap)return;var L=ui.ap.look,dark=effDark(L.mode),pv=$('#pv');
  if(pv)setVars(pv,computeVars(L,dark));
  var n=$('#apNow');if(n)n.textContent=themeName(L,ui.ap.themeId)+' · '+(L.mode==='auto'?'Auto ('+(dark?'Dark':'Light')+')':dark?'Dark':'Light');
  var b=$('#apApply');if(b){b.disabled=!apDirty();b.textContent=apDirty()?'Apply':'Applied'}
}
function segBtns(act,cur,opts){return '<div class="seg" role="group">'+opts.map(function(o){return '<button type="button" data-act="'+act+'" data-v="'+o[0]+'" aria-pressed="'+(String(cur)===String(o[0]))+'">'+o[1]+'</button>'}).join('')+'</div>'}
function radiusLabel(r){return r<.2?'Square':r<.7?'Subtle':r<1.15?'Standard':r<1.4?'Round':'Extra round'}
function apRender(){
  var L=ui.ap.look,s=state.settings,ctl=$('#apCtl');if(!ctl)return;
  var dark=effDark(L.mode);
  var themes=allThemes(),curT=themeById(ui.ap.themeId),isCustomSel=curT&&curT.custom;
  var html='<div class="glabel">Themes</div><div class="thms">'+themes.map(function(t){var v=computeVars(t.look,effDark(t.look.mode));
      return '<button type="button" class="thm" data-act="ap-theme" data-id="'+esc(t.id)+'" aria-pressed="'+(lookKey(t.look)===lookKey(L)&&ui.ap.themeId===t.id)+'"><span class="sw3"><i style="background:'+v['--bg']+'"></i><i style="background:'+v['--card']+'"></i><i style="background:'+v['--accent']+'"></i></span><b>'+esc(t.name)+'</b><span>'+(t.custom?'Saved':t.look.mode==='auto'?'Auto':t.look.mode==='dark'?'Dark':'Light')+'</span></button>'}).join('')+'</div>'+
    '<div class="group"><div class="savebox"><label class="sr" for="apName">Theme name</label><input id="apName" type="text" maxlength="24" placeholder="Name this look"><button class="btn" data-act="ap-save">Save</button></div>'+
      (isCustomSel&&lookKey(curT.look)!==lookKey(L)?'<button class="frow" style="width:100%;text-align:left" data-act="ap-update">'+tile('star','blue','sm')+'<span class="lbl">Save changes to “'+esc(curT.name)+'”</span></button>':'')+
      (s.themes||[]).map(function(t){return '<div class="frow"><span class="lbl">'+esc(t.name)+'</span><button class="mini-del" data-act="ap-del" data-id="'+esc(t.id)+'" aria-label="Delete theme '+esc(t.name)+'">'+I.trash+'</button></div>'}).join('')+
    '</div><p class="ghint">Saved themes keep every setting below. Pick one, tweak it, and save it again.</p>'+
    '<div class="glabel">Mode</div>'+segBtns('ap-mode',L.mode,[['light','Light'],['dark','Dark'],['auto','Automatic']])+
    '<p class="ghint" style="margin-top:-6px">Automatic follows your iPhone’s Light/Dark setting'+(L.mode==='auto'?' (now '+(dark?'Dark':'Light')+')':'')+'.</p>'+
    '<div class="glabel">Accent color</div><div class="group"><div class="swatches">'+ACCENT_SW.map(function(c){return '<button type="button" class="sw accent-sw" data-act="ap-accent" data-v="'+c+'" aria-pressed="'+(L.accent.toLowerCase()===c)+'" aria-label="Accent '+c+'" style="background:'+c+';color:'+c+'">'+I.checkPlain.replace('stroke="currentColor"','stroke="#fff"')+'</button>'}).join('')+
      '<label class="cpick" aria-pressed="'+(ACCENT_SW.indexOf(L.accent.toLowerCase())<0)+'"><span class="sr">Custom accent color</span><input type="color" id="apAccentC" value="'+esc(L.accent)+'"></label></div></div>'+
    '<div class="glabel">Background</div><div class="group"><div class="swatches">'+Object.keys(BGS).map(function(k){var c=BGS[k][dark?1:0];return '<button type="button" class="sw bgsw" data-act="ap-bg" data-v="'+k+'" aria-pressed="'+(L.bg===k)+'" aria-label="'+BGNAMES[k]+' background" style="background:'+c+';box-shadow:inset 0 0 0 1px '+mix(c,dark?'#ffffff':'#000000',.2)+'"></button>'}).join('')+
      '<label class="cpick" aria-pressed="'+(L.bg==='custom')+'"><span class="sr">Custom background color</span><input type="color" id="apBgC" value="'+esc(L.bgCustom||'#f6f5f2')+'"></label></div></div>'+
    '<p class="ghint">Any color works. Daybook keeps it light in Light mode and deep in Dark mode so text stays readable.</p>'+
    '<div class="glabel">Card style</div>'+segBtns('ap-card',L.card,[['soft','Soft'],['flat','Flat'],['outline','Outline'],['elevated','Raised']])+
    '<div class="glabel">Corners</div><div class="group"><div class="range"><label class="sr" for="apRadius">Corner roundness</label><input type="range" id="apRadius" min="0" max="1.6" step="0.05" value="'+L.radius+'"><small id="apRadiusL">'+radiusLabel(L.radius)+'</small></div></div>'+
    '<div class="glabel">Density</div>'+segBtns('ap-density',L.density,[['compact','Compact'],['comfy','Comfortable'],['spacious','Spacious']])+
    '<div class="glabel">Font</div><div class="fonts">'+Object.keys(FONTS).map(function(k){var f=FONTS[k];return '<button type="button" class="font-opt" data-act="ap-font" data-v="'+k+'" aria-pressed="'+(L.font===k)+'"><b style="font-family:'+esc(f.stack)+'">Aa '+f.name+'</b><span>'+f.sub+'</span></button>'}).join('')+'</div>'+
    '<div class="glabel">Text size</div>'+segBtns('ap-size',L.size,[['s','Small'],['m','Medium'],['l','Large']])+
    '<div class="glabel">Headings</div><div class="group"><div class="range"><label class="sr" for="apHeading">Heading size</label><input type="range" id="apHeading" min="0.8" max="1.3" step="0.05" value="'+L.heading+'"><small id="apHeadingL">'+Math.round(L.heading*100)+'%</small></div>'+
      '<div class="frow"><label for="apBoldHead">Bold headings</label><span class="switch"><input type="checkbox" id="apBoldHead"'+(L.boldHead?' checked':'')+'><span></span></span></div></div>'+
    '<div class="glabel">Text weight</div>'+segBtns('ap-weight',L.weight,[['light','Light'],['regular','Regular'],['medium','Medium']])+
    '<div class="glabel">Motion</div>'+segBtns('ap-motion',s.motion||'full',[['full','Full'],['reduced','Reduced'],['off','Off']])+
    '<p class="ghint" style="margin-top:-6px">'+(mqRM.matches?'<b>iOS Reduce Motion is on</b>, so Daybook keeps motion reduced. ':'')+'Motion changes apply right away. Reduced keeps gentle fades; Off turns every animation off.</p>'+
    '<div class="glabel">Home Screen icon</div><div class="group"><div class="icos">'+ICON_SET.map(function(ic){return '<button type="button" class="ico-opt" data-act="ap-icon" data-v="'+ic[0]+'" aria-pressed="'+((ui.ap.icon||s.icon||'original')===ic[0])+'"><img src="'+(ic[0]==='original'?'apple-touch-icon.png':'apple-touch-icon-'+ic[0]+'.png')+'" alt="" width="64" height="64">'+ic[1]+'</button>'}).join('')+'</div>'+
      (ui.ap.icon?iconSteps(ui.ap.icon):'')+'</div>'+
    '<p class="ghint">iOS sets a web app’s icon once, when you add it to the Home Screen. Daybook can’t change it afterwards. Pick one above to see how to switch.</p>';
  ctl.innerHTML=html;apPreview();
}
function iconUrl(k){var base=location.origin+location.pathname.replace(/index\.html$/,'');return base+(k==='original'?'':'?icon='+k)}
function iconSteps(k){
  return '<div style="padding:0 14px 14px"><ol class="steps">'+
    '<li>Export a backup first: Settings › Backup › Export. A new Home Screen copy starts empty because iOS gives each copy its own storage.</li>'+
    '<li>Copy the link below, then paste it into <b>Safari</b>.</li>'+
    '<li>Tap Share › <b>Add to Home Screen</b>. The '+esc(ICON_SET.filter(function(i){return i[0]===k})[0][1])+' icon appears.</li>'+
    '<li>Open the new icon and go to Settings › Backup › Restore.</li>'+
    '<li>Delete the old Daybook icon. Deleting it erases that copy’s data, so restore first.</li></ol>'+
    '<div class="code" id="iconLink">'+esc(iconUrl(k))+'</div><button class="btn secondary" style="margin-top:10px" data-act="ap-copylink">Copy install link</button></div>';
}
function apSet(k,v,rerender){ui.ap.look[k]=v;ui.ap.themeId=matchThemeId(ui.ap.look,ui.ap.themeId);if(rerender===false)apPreview();else apRender()}
function matchThemeId(look,cur){var c=themeById(cur);if(c&&lookKey(c.look)===lookKey(look))return cur;var m=allThemes().filter(function(t){return lookKey(t.look)===lookKey(look)})[0];return m?m.id:(c&&c.custom?cur:'custom')}
function apApply(){
  var s=state.settings;s.look=cloneLook(ui.ap.look);s.themeId=matchThemeId(s.look,ui.ap.themeId);
  persist('core');applyLook();renderAll();apRender();toast('Appearance updated');haptic();
}

