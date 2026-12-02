/* Daybook: The animated pixel-art water drop.
   Plain script (not a module): all js/*.js files share one scope and load in the order listed in index.html. */
'use strict';

/* ================= pixel-art water drop (canvas, ~1k cells, 30 fps, pauses when hidden) ================= */
var DROP=window.DROP=(function(){
  var MW=[2,2,4,4,6,8,8,10,12,12,14,14,16,16,16,16,14,14,12,8]; // row widths of a 16x20 drop sprite
  var SW=16,SH=MW.length,GW=34,GH=36,CX=17,TOP=9,BASE=TOP+SH; // grid + sprite placement
  var HL=[[5,7],[3,10],[3,11],[3,12],[4,13]],FACE=[[5,13],[10,13],[6,15],[7,16],[8,16],[9,15]];
  function inM(c,r){if(r<0||r>=SH)return false;var w=MW[r],l=(SW-w)/2;return c>=l&&c<l+w}
  var sims={},list=[],raf=0,last=0,vis=new Set(),io=null,pal=null;
  function sim(role){return sims[role]||(sims[role]={p:0,shown:-1,E:0,sq:0,sv:0,parts:[],rips:[],bub:[],fall:[],t0:performance.now()-Math.random()*3000,spark:0})}
  function stage(p){return p<=0.001?0:p<.5?1:p<.999?2:3}
  function stageName(p){return ['Empty — tap + to start','Getting started','Halfway there','Goal reached!'][stage(p)]+(p>=.75&&p<.999?' · almost there':'')}
  function recolor(){
    var dark=document.documentElement.getAttribute('data-dark')==='1';
    pal=dark?{out:'#8fd0ff',glass:'#15324a',glass2:'#112a3f',shadow:'rgba(0,0,0,.35)',ink:'#0b1d30',
        w:[['#a8dcff','#5fb6f2','#3f93dc'],['#9ad8ff','#47a6ee','#2a7fd2'],['#c9f0ff','#3ba8f4','#1f73cf']],hl:'#e8f7ff',spark:'#ffd54a'}
      :{out:'#1d3f74',glass:'#e6f3fd',glass2:'#d4e8f8',shadow:'rgba(30,60,110,.16)',ink:'#16335f',
        w:[['#c4e8ff','#7fc8f6','#5ab3ee'],['#aee0ff','#4aa8ec','#2f86d6'],['#d8f4ff','#36a5f0','#1f72cf']],hl:'#ffffff',spark:'#f5b800'};
    list.forEach(draw1);
  }
  function mount(){
    if(!pal)recolor();
    list=$$('canvas.pxdrop').map(function(c){
      var role=c.getAttribute('data-role'),S=sim(role),p=Math.max(0,Math.min(1,+c.getAttribute('data-p')||0));
      S.p=p;if(S.shown<0)S.shown=p;
      var dpr=Math.min(window.devicePixelRatio||1,3),w=c.clientWidth||68,cs=Math.max(1,Math.round(w*dpr/GW));
      c.width=GW*cs;c.height=GH*cs;return {c:c,ctx:c.getContext('2d'),cs:cs,role:role};
    });
    if('IntersectionObserver' in window){if(io)io.disconnect();io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)vis.add(e.target);else vis.delete(e.target)});kick0()});list.forEach(function(d){io.observe(d.c)})}
    else list.forEach(function(d){vis.add(d.c)});
    list.forEach(draw1);kick0();
  }
  function live(){return motion()==='full'}
  function kick0(){if(!raf&&live()&&list.length&&!document.hidden)raf=requestAnimationFrame(loop)}
  function loop(now){
    raf=0;if(!live()||document.hidden)return;
    var active=list.filter(function(d){return d.c.isConnected&&(vis.has(d.c)||!io)});if(!active.length)return;
    var dt=Math.min(.05,(now-(last||now))/1000);
    if(now-last>=31){last=now;Object.keys(sims).forEach(function(k){step(sims[k],dt||.033)});active.forEach(draw1)}
    raf=requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange',function(){if(!document.hidden){last=0;kick0()}});
  function step(S,dt){
    S.shown+=(S.p-S.shown)*Math.min(1,dt*3.2);
    S.E*=Math.exp(-dt*1.5);
    var a=-200*S.sq-11*S.sv;S.sv+=a*dt;S.sq+=S.sv*dt;
    S.parts=S.parts.filter(function(q){q.vy+=70*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.life-=dt;return q.life>0&&q.y<GH});
    S.rips=S.rips.filter(function(r){r.r+=16*dt;r.life-=dt;return r.life>0});
    S.fall=S.fall.filter(function(f){f.vy+=120*dt;f.y+=f.vy*dt;var surf=TOP+1+(1-S.shown)*(SH-2);if(f.y>=surf-1){splash(S,.9,9);return false}return true});
    if(S.shown>.12&&S.bub.length<3&&Math.random()<dt*(S.shown>.5?1.4:.8))S.bub.push({c:4+Math.floor(Math.random()*8),r:SH-3,ph:Math.random()*6});
    S.bub=S.bub.filter(function(b){b.r-=dt*3.2;return b.r>TOP*0+1+(1-S.shown)*(SH-2)+1});
    S.spark=Math.max(0,S.spark-dt);
  }
  function splash(S,amt,n){
    S.E=Math.min(1.6,S.E+amt);S.sv+=2.2*amt;
    for(var i=0;i<n;i++){var a=-Math.PI/2+(Math.random()-.5)*2.1,sp=14+Math.random()*16;S.parts.push({x:CX+(Math.random()-.5)*5,y:TOP+3,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:.7+Math.random()*.4})}
    S.rips.push({r:3,life:.75});S.rips.push({r:1,life:.55});
  }
  function kick(kind,role){
    Object.keys(sims).forEach(function(k){
      if(role&&k!==role)return;var S=sims[k];
      if(!live())return;
      if(kind==='add')S.fall.push({y:0,vy:20});
      else if(kind==='remove'){S.E=Math.min(1.6,S.E+.5);S.sv-=1.2}
      else if(kind==='goal'){splash(S,1.4,18);S.spark=2.2}
      else splash(S,1,12);
    });
    kick0();
  }
  function setP(p){Object.keys(sims).forEach(function(k){sims[k].p=Math.max(0,Math.min(1,p))});if(!live()){Object.keys(sims).forEach(function(k){sims[k].shown=sims[k].p});list.forEach(draw1)}}
  function draw1(d){
    var S=sim(d.role),ctx=d.ctx,cs=d.cs,on=live();if(!pal)return;
    var t=on?(performance.now()-S.t0)/1000:0,p=on?S.shown:S.p,st=stage(p),W=pal.w[Math.max(0,st-1)];
    ctx.clearRect(0,0,d.c.width,d.c.height);
    function px(x,y,col){if(x<0||y<0||x>=GW||y>=GH)return;ctx.fillStyle=col;ctx.fillRect(x*cs,y*cs,cs,cs)}
    // spin: slow Y-axis turn that lingers face-on and back-on
    var u=(t/8)%1,th=2*Math.PI*u-.45*Math.sin(4*Math.PI*u),sx=on?Math.cos(th):1,sxa=Math.max(.16,Math.abs(sx)),front=sx>=0;
    var tilt=on?Math.sin(t*1.25)*.06:0,bob=on?Math.round(Math.sin(t*2.1)*.9):0,sqy=1-Math.max(-.25,Math.min(.3,S.sq)),sqx=1+Math.max(-.2,Math.min(.3,S.sq))*.55;
    var ct=Math.cos(-tilt),stt=Math.sin(-tilt),pivY=BASE+bob;
    // ground shadow
    var shw=Math.round((6+2*sxa)*sqx);for(var i=-shw;i<shw;i++){px(CX+i,BASE+2,pal.shadow);if(Math.abs(i)<shw-2)px(CX+i,BASE+3,pal.shadow)}
    // ripples (dithered as they fade)
    S.rips.forEach(function(r){var n=Math.max(12,Math.round(r.r*7));for(var k=0;k<n;k++){if(r.life<.35&&k%2)continue;var a=k/n*Math.PI*2;px(Math.round(CX+Math.cos(a)*r.r),Math.round(BASE+2.5+Math.sin(a)*r.r*.28),W[1])}});
    var lvl=1+(1-p)*(SH-2),E=S.E;
    for(var gy=0;gy<GH;gy++)for(var gx=0;gx<GW;gx++){
      var X=gx+.5-CX,Y=gy+.5-pivY,rx=X*ct+Y*stt,ry=-X*stt+Y*ct;
      var ux=rx/(sxa*sqx),uy=ry/sqy,c=Math.floor(ux+SW/2),r=Math.floor(uy+SH);
      if(!inM(c,r))continue;
      var cc=front?c:SW-1-c,col;
      if(!inM(c-1,r)||!inM(c+1,r)||!inM(c,r-1)||!inM(c,r+1)){col=pal.out}
      else{
        var wv=on?Math.sin(cc*.8+t*3.2)*.55+Math.sin(cc*1.7-t*2.3)*.3+E*1.7*Math.sin(cc*.9+t*11):Math.sin(cc*.8)*.4;
        var surf=lvl+(p>.999?0:wv);
        if(p>.001&&r>=surf){col=r<surf+1?W[0]:r>surf+(SH-surf)*.55?W[2]:W[1];
          if(st===3&&on){var band=((cc+r*.6)-(t*10%44)+8);if(band>0&&band<1.6)col=pal.hl}
        }else col=(!inM(c+(front?2:-2),r))?pal.glass2:pal.glass;
        if(sxa>.45&&HL.some(function(h){return h[0]===cc&&h[1]===r}))col=pal.hl;
        if(st===3&&sx>.55&&FACE.some(function(h){return h[0]===cc&&h[1]===r}))col=pal.ink;
      }
      px(gx,gy,col);
    }
    // bubbles
    if(on&&sxa>.7)S.bub.forEach(function(b){var c=b.c+Math.round(Math.sin(t*4+b.ph)*.6),r=Math.round(b.r),gx=Math.round(CX+(c-SW/2+.5)*sxa*sqx),gy=Math.round(pivY-SH+b.r);if(inM(c-1,r)&&inM(c+1,r))px(gx,gy,W[0])});
    // falling droplet + splash particles
    S.fall.forEach(function(f){var y=Math.round(f.y);px(CX,y,W[1]);px(CX-1,y,W[1]);px(CX,y-1,W[0]);px(CX-1,y+1,W[2]);px(CX,y+1,W[2])});
    S.parts.forEach(function(q){px(Math.round(q.x),Math.round(q.y),q.life<.25?W[0]:W[1])});
    // goal sparkles orbit the drop
    if(st===3){var n=on?3:2;for(var k=0;k<n;k++){var a=(on?t*1.1:0)+k*2*Math.PI/n,ex=Math.round(CX+Math.cos(a)*13),ey=Math.round(TOP+11+Math.sin(a)*12),big=on?((t*3+k)%2<1):true;
      px(ex,ey,'#fff');px(ex-1,ey,pal.spark);px(ex+1,ey,pal.spark);px(ex,ey-1,pal.spark);px(ex,ey+1,pal.spark);if(big||S.spark>0){px(ex-2,ey,pal.spark);px(ex+2,ey,pal.spark);px(ex,ey-2,pal.spark);px(ex,ey+2,pal.spark)}}}
  }
  return {mount:mount,kick:kick,setP:setP,recolor:recolor,stageName:stageName,_sims:sims};
})();

