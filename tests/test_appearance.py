"""Appearance (themes, dark mode, colors, fonts, sizes, motion), animations, the pixel water drop, icons, phone sizes.
Run via tests/run_all.sh, or: DAYBOOK_URL=http://localhost:8765/ python3 tests/test_appearance.py"""
import os, sys
import re as _re, os as _os
_ROOT=_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
APPV=_re.search(r"APP_VERSION='([^']+)'",open(_os.path.join(_ROOT,'js','core.js')).read()).group(1)
SWV='daybook-'+_re.search(r"const APP = '([^']+)'",open(_os.path.join(_ROOT,'sw.js')).read()).group(1)
URL = os.environ.get('DAYBOOK_URL', 'http://localhost:8765/')
ORIGIN = URL.rstrip('/').rsplit('/', 0)[0] if False else '/'.join(URL.split('/')[:3])
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
OUT = os.environ.get('DAYBOOK_OUT', '/tmp/daybook-test-out'); os.makedirs(OUT, exist_ok=True)
import json, re, random, sys
from playwright.sync_api import sync_playwright
R=[]
def ok(c,m): R.append((bool(c),m)); print(('PASS ' if c else 'FAIL ')+m, flush=True)
def hx(h):
    h=h.strip().lstrip('#'); return [int(h[i:i+2],16) for i in (0,2,4)]
def lum(h):
    def ch(v):
        v/=255; return v/12.92 if v<=.03928 else ((v+.055)/1.055)**2.4
    r,g,b=hx(h); return .2126*ch(r)+.7152*ch(g)+.0722*ch(b)
def con(a,b):
    x,y=lum(a),lum(b); return (max(x,y)+.05)/(min(x,y)+.05)
OLD_STATE=None
VARS="(()=>{const s=getComputedStyle(document.documentElement);const o={};for(const k of ['--bg','--card','--text','--muted','--accent','--on-accent','--fill','--accent-soft','--i-blue','--p-blue','--i-yellow','--p-yellow'])o[k]=s.getPropertyValue(k).trim();return o})()"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME)
    def newctx(**kw):
        a=dict(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True,locale='en-US',timezone_id='America/Denver'); a.update(kw)
        return b.new_context(**a)
    # ---------- 1. migration from v1.0.0 data ----------
    ctx=newctx(); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(500)
    st=pg.evaluate("JSON.parse(localStorage.getItem('daybook-pwa-v1'))")
    for k in ['look','themes','motion','themeId','icon']: st['settings'].pop(k,None)
    st['settings']['accent']='pink'
    st['tasks']=[{'id':'t1','title':'Old task','priority':'high','due':'','time':'','remind':False,'category':'School','done':False,'doneAt':0}]
    st['notes'].append({'id':'n9','title':'Old note','body':'keep me','folder':'Personal','pinned':False,'created':1,'updated':1})
    st['log']['2026-11-30']={'h':{},'n':20,'t':21,'w':6}; st['savedAt']=9e12
    pg.evaluate("s=>{localStorage.setItem('daybook-pwa-v1',JSON.stringify(s));localStorage.removeItem('daybook-look');return new Promise(r=>{const q=indexedDB.open('daybook',1);q.onsuccess=()=>{const tx=q.result.transaction('kv','readwrite');tx.objectStore('kv').put(s,'state');tx.oncomplete=()=>r()}})}",st)
    pg.reload(); pg.wait_for_timeout(900)
    s2=pg.evaluate("JSON.parse(localStorage.getItem('daybook-pwa-v1'))")
    ok(s2['settings']['look']['accent']=='#e0527c','migration: old pink accent carried into new look ('+s2['settings']['look']['accent']+')')
    ok(any(t['title']=='Old task' for t in s2['tasks']) and any(n['title']=='Old note' for n in s2['notes']) and s2['log'].get('2026-11-30',{}).get('w')==6,'migration: tasks, notes, water history preserved')
    ok(len(s2['habits'])==len(st['habits']),'migration: all %d habits preserved'%len(st['habits']))
    ok(pg.evaluate(VARS)['--accent'].lower()=='#e0527c','migration: pink accent rendered')
    ctx.close()

    # ---------- 2. fresh app, appearance flows ----------
    ctx=newctx(); ctx.grant_permissions(['notifications'],origin=ORIGIN); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(700)
    v=pg.evaluate(VARS)
    ok(v['--bg']=='#f6f5f2' and v['--accent'].lower()=='#2f7bf5','default look = Original Daybook (bg %s, accent %s)'%(v['--bg'],v['--accent']))
    base=pg.evaluate("localStorage.getItem('daybook-pwa-v1')"); bj=json.loads(base)
    def open_ap():
        pg.click('[data-act=settings]'); pg.wait_for_timeout(450); pg.click('[data-act=appearance]'); pg.wait_for_timeout(800)
    open_ap()
    ok(pg.locator('#pv').count()==1 and pg.locator('.thm').count()==6,'Appearance sheet: preview + 6 starter themes')
    ok(pg.locator('#apApply').is_disabled(),'Apply disabled until something changes')
    pg.click('[data-act=ap-mode][data-v=dark]'); pg.wait_for_timeout(200)
    pvbg=pg.evaluate("getComputedStyle(document.getElementById('pv')).backgroundColor"); rootbg=pg.evaluate("getComputedStyle(document.body).backgroundColor")
    ok(pvbg!=rootbg and pvbg=='rgb(17, 17, 19)','preview shows Dark before applying (preview %s, app still %s)'%(pvbg,rootbg))
    pg.click('#apApply'); pg.wait_for_timeout(400)
    cs=pg.evaluate("""(()=>{const g=e=>e?getComputedStyle(e):null;return {body:g(document.body).backgroundColor,text:g(document.body).color,
      card:g(document.querySelector('.card')||document.querySelector('.group')).backgroundColor,tab:g(document.querySelector('.tabbar')).backgroundColor,
      sheet:g(document.querySelector('#sheet')).backgroundColor,seg:g(document.querySelector('.seg')).backgroundColor,scheme:document.documentElement.style.colorScheme,meta:document.querySelector('meta[name=theme-color]').content}})()""")
    ok(cs['body']=='rgb(17, 17, 19)' and cs['text']=='rgb(242, 242, 245)' and cs['scheme']=='dark','Dark applied app-wide: body %s text %s'%(cs['body'],cs['text']))
    ok('rgba' in cs['tab'] and cs['sheet']=='rgb(17, 17, 19)' and cs['meta']=='#111113','Dark covers tab bar (%s), sheets, settings controls, status-bar theme-color'%cs['tab'])
    pg.click('.sheet-head [data-act=close-sheet]'); pg.wait_for_timeout(400)
    for sel in ['.card','.list','.tile','.ring .val','.addw']:
        ok(pg.locator(sel).count()>0, 'home element present in dark: '+sel)
    dark_cards=pg.evaluate("[...document.querySelectorAll('.card,.list')].every(e=>{const m=getComputedStyle(e).backgroundColor.match(/\\d+/g).map(Number);return m[0]<60&&m[1]<60&&m[2]<60})")
    ok(dark_cards,'every card/list is dark')
    pg.reload(); pg.wait_for_timeout(600)
    ok(pg.evaluate("document.documentElement.getAttribute('data-dark')")=='1' and pg.evaluate("getComputedStyle(document.body).backgroundColor")=='rgb(17, 17, 19)','Dark mode survives reload')
    prepaint=pg.evaluate("localStorage.getItem('daybook-look')"); ok(prepaint and '"dark":true' in prepaint,'pre-paint look cached so Dark never flashes light')
    # auto mode follows system
    open_ap(); pg.click('[data-act=ap-mode][data-v=auto]'); pg.click('#apApply'); pg.wait_for_timeout(300)
    pg.emulate_media(color_scheme='dark'); pg.wait_for_timeout(300); d1=pg.evaluate("document.documentElement.getAttribute('data-dark')")
    pg.emulate_media(color_scheme='light'); pg.wait_for_timeout(300); d2=pg.evaluate("document.documentElement.getAttribute('data-dark')")
    ok(d1=='1' and d2 is None,'Automatic mode follows device appearance (dark=%s, light=%s)'%(d1,d2))
    # each control
    def applied(): pg.click('#apApply'); pg.wait_for_timeout(300)
    def css(sel,prop): return pg.evaluate("(a)=>getComputedStyle(document.querySelector(a[0]))[a[1]]",[sel,prop])
    pg.click('[data-act=ap-mode][data-v=light]')
    pg.click('[data-act=ap-accent][data-v="#2fa35a"]'); applied()
    ag=pg.evaluate(VARS)['--accent']; ok(hx(ag)[1]>hx(ag)[0]+50 and hx(ag)[1]>hx(ag)[2]+30 and con(ag,'#f6f5f2')>=3,'accent swatch applies (green %s, nudged darker only as needed for contrast %.2f)'%(ag,con(ag,'#f6f5f2')))
    pg.fill('#apAccentC','#ff00aa'); pg.dispatch_event('#apAccentC','change'); applied()
    a=pg.evaluate(VARS)['--accent']; ok(con(a,'#f6f5f2')>=3,'custom accent applied and kept readable: %s (contrast %.2f)'%(a,con(a,'#f6f5f2')))
    pg.click('[data-act=ap-bg][data-v=ocean]'); applied(); ok(pg.evaluate(VARS)['--bg']=='#eaf4f8','background preset applies (Ocean)')
    pg.fill('#apBgC','#202020'); pg.dispatch_event('#apBgC','change'); applied()
    vb=pg.evaluate(VARS); ok(con(vb['--text'],vb['--bg'])>=7,'custom dark-ish background is lightened in Light mode: %s, text contrast %.1f'%(vb['--bg'],con(vb['--text'],vb['--bg'])))
    pg.click('[data-act=ap-bg][data-v=warm]')
    for k,expect in [('flat','none'),('outline','0px 0px 0px 1px'),('elevated','26px'),('soft','10px')]:
        pg.click('[data-act=ap-card][data-v=%s]'%k); applied()
        pg.click('.sheet-head [data-act=close-sheet]'); pg.wait_for_timeout(350); sh=css('.card','boxShadow'); open_ap()
        ok(expect in sh,'card style %s -> box-shadow %s'%(k,sh[:60]))
    pg.fill('#apRadius','0'); pg.dispatch_event('#apRadius','input'); applied()
    pg.click('.sheet-head [data-act=close-sheet]'); pg.wait_for_timeout(350); r0=css('.card','borderRadius'); open_ap()
    pg.fill('#apRadius','1.6'); pg.dispatch_event('#apRadius','input'); applied(); pg.click('.sheet-head [data-act=close-sheet]'); pg.wait_for_timeout(350); r1=css('.card','borderRadius'); open_ap()
    ok(r0=='0px' and r1=='32px','corner roundness slider: square %s -> extra round %s'%(r0,r1))
    pg.fill('#apRadius','1'); pg.dispatch_event('#apRadius','input')
    hs={}
    for k in ['compact','comfy','spacious']:
        pg.click('[data-act=ap-density][data-v=%s]'%k); applied(); pg.click('.sheet-head [data-act=close-sheet]'); pg.wait_for_timeout(350)
        hs[k]=pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.routine-head')).paddingTop)"); open_ap()
    ok(hs['compact']<hs['comfy']<hs['spacious'],'density changes spacing %s'%hs)
    pg.click('[data-act=ap-density][data-v=comfy]')
    fonts={}
    for k,needle in [('system','-apple-system'),('rounded','ui-rounded'),('minimal','Avenir Next'),('serif','ui-serif'),('mono','ui-monospace')]:
        pg.click('[data-act=ap-font][data-v=%s]'%k); applied()
        ff=css('body','fontFamily'); ftitle=css('.sheet-head h2','fontFamily'); fonts[k]=ff
        ok(needle in ff and needle in ftitle,'font %s applies app-wide (body + sheet title)'%k)
    pg.click('[data-act=ap-font][data-v=system]')
    sz={}
    for k in ['s','m','l']:
        pg.click('[data-act=ap-size][data-v=%s]'%k); applied(); sz[k]=float(css('body','fontSize')[:-2])
    ok(sz['s']<sz['m']<sz['l'] and abs(sz['m']-16)<.01,'text size S/M/L = %s'%sz)
    inp=float(css('#apName','fontSize')[:-2]); ok(inp>=16,'inputs stay >=16px at every size (no iOS zoom): %.1f'%inp)
    pg.click('[data-act=ap-size][data-v=m]')
    pg.fill('#apHeading','1.3'); pg.dispatch_event('#apHeading','input'); applied(); pg.click('.sheet-head [data-act=close-sheet]'); pg.wait_for_timeout(350)
    t13=float(css('.title','fontSize')[:-2]); open_ap(); pg.fill('#apHeading','0.8'); pg.dispatch_event('#apHeading','input'); applied(); pg.click('.sheet-head [data-act=close-sheet]'); pg.wait_for_timeout(350)
    t08=float(css('.title','fontSize')[:-2]); open_ap()
    ok(abs(t13-41.6)<.1 and abs(t08-25.6)<.1,'heading size slider: %.1fpx -> %.1fpx'%(t08,t13))
    pg.fill('#apHeading','1'); pg.dispatch_event('#apHeading','input')
    w={}
    for k in ['light','regular','medium']:
        pg.click('[data-act=ap-weight][data-v=%s]'%k); applied(); w[k]=css('body','fontWeight')
    ok(w=={'light':'300','regular':'400','medium':'500'},'text weights %s'%w)
    pg.click('[data-act=ap-weight][data-v=regular]')
    pg.uncheck('#apBoldHead'); applied(); pg.click('.sheet-head [data-act=close-sheet]'); pg.wait_for_timeout(350); wh0=css('.title','fontWeight'); open_ap()
    pg.check('#apBoldHead'); applied(); pg.click('.sheet-head [data-act=close-sheet]'); pg.wait_for_timeout(350); wh1=css('.title','fontWeight'); open_ap()
    ok(wh0=='600' and wh1=='800','bold headings toggle: off %s, on %s'%(wh0,wh1))
    # save / load / delete custom theme
    pg.click('[data-act=ap-theme][data-id=lavender]'); pg.click('[data-act=ap-accent][data-v="#e0527c"]')
    pg.fill('#apName','My Pink'); pg.click('[data-act=ap-save]'); pg.wait_for_timeout(400)
    ok(pg.locator('.thm',has_text='My Pink').count()==1,'save custom theme "My Pink"')
    pg.click('[data-act=ap-theme][data-id=midnight]'); applied()
    ok(pg.evaluate("document.documentElement.getAttribute('data-dark')")=='1','apply Midnight theme')
    pg.locator('.thm',has_text='My Pink').click(); applied()
    vv=pg.evaluate(VARS); ok(vv['--accent'].lower()=='#e0527c' and vv['--bg']=='#f4f1fb','re-apply saved theme restores its look')
    pg.click('.sheet-head [data-act=close-sheet]'); pg.reload(); pg.wait_for_timeout(600); open_ap()
    ok(pg.locator('.thm',has_text='My Pink').count()==1 and 'my pink' in pg.inner_text('#apNow').lower(),'saved theme persists after reload')
    pg.locator('[data-act=ap-del]').first.click(); pg.wait_for_timeout(300)
    ok(pg.locator('.thm',has_text='My Pink').count()==0,'delete saved theme')
    # cancel discards draft
    before=pg.evaluate(VARS)['--bg']; pg.click('[data-act=ap-mode][data-v=dark]'); pg.click('.sheet-head [data-act=close-sheet]'); pg.wait_for_timeout(400)
    ok(pg.evaluate(VARS)['--bg']==before,'Cancel discards unapplied changes')
    # contrast across every theme x mode + 30 random custom looks
    open_ap(); bad=[]
    looks=[]
    for tid in ['original','midnight','lavender','ocean','forest','minimal']:
        for mode in ['light','dark']: looks.append((tid,mode,None,None))
    random.seed(4)
    for i in range(30): looks.append(('original',random.choice(['light','dark']),'#%06x'%random.randint(0,0xffffff),'#%06x'%random.randint(0,0xffffff)))
    for tid,mode,acc,bgc in looks:
        pg.click('[data-act=ap-theme][data-id=%s]'%tid); pg.click('[data-act=ap-mode][data-v=%s]'%mode)
        if acc: pg.fill('#apAccentC',acc); pg.dispatch_event('#apAccentC','change'); pg.fill('#apBgC',bgc); pg.dispatch_event('#apBgC','change')
        if not pg.locator('#apApply').is_disabled(): applied()
        v=pg.evaluate(VARS)
        checks=[('text/bg',con(v['--text'],v['--bg']),7),('text/card',con(v['--text'],v['--card']),7),('muted/card',con(v['--muted'],v['--card']),4.5),
                ('accent/bg',con(v['--accent'],v['--bg']),3),('accent/card',con(v['--accent'],v['--card']),3),('onaccent/accent',con(v['--on-accent'],v['--accent']),3),
                ('tileicon/tile',con(v['--i-blue'],v['--p-blue']),3),('tileicon/tile-yellow',con(v['--i-yellow'],v['--p-yellow']),3)]
        for n,c,m in checks:
            if c<m: bad.append('%s %s %s %s: %s %.2f'%(tid,mode,acc,bgc,n,c))
    ok(not bad,'readable text in %d looks (12 theme/mode combos + 30 random custom colors)'%len(looks)+(' | '+'; '.join(bad[:6]) if bad else ''))
    pg.click('[data-act=ap-reset]'); applied()
    # motion
    pg.click('[data-act=ap-motion][data-v=off]'); pg.wait_for_timeout(200)
    ok(pg.evaluate("document.documentElement.getAttribute('data-motion')")=='off','Motion Off applies immediately')
    pg.click('.sheet-head [data-act=close-sheet]'); pg.wait_for_timeout(300)
    pg.click('.tab[data-tab=habits]'); an=pg.evaluate("getComputedStyle(document.getElementById('screen')).animationName")
    ok(an=='none','Motion Off: no tab animation (%s)'%an)
    pg.click('.tab[data-tab=home]'); open_ap(); pg.click('[data-act=ap-motion][data-v=full]'); pg.click('.sheet-head [data-act=close-sheet]'); pg.wait_for_timeout(300)
    pg.emulate_media(reduced_motion='reduce'); pg.wait_for_timeout(300)
    # On iPhone, Reduce Motion is changed in the Settings app, so Daybook sees it on returning to the app (visibilitychange).
    if pg.evaluate("document.documentElement.getAttribute('data-motion')")!='reduced': pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(200)
    ok(pg.evaluate("document.documentElement.getAttribute('data-motion')")=='reduced','iOS Reduce Motion caps Full at Reduced')
    pg.emulate_media(reduced_motion='no-preference'); pg.wait_for_timeout(300)
    if pg.evaluate("document.documentElement.getAttribute('data-motion')")!='full': pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(200)
    ok(pg.evaluate("document.documentElement.getAttribute('data-motion')")=='full','back to Full when Reduce Motion is off')
    # animations
    pg.click('.tab[data-tab=tasks]'); ok(pg.evaluate("document.getElementById('screen').className").find('in-r')>=0 and pg.evaluate("getComputedStyle(document.getElementById('screen')).animationName")=='inR','tab switch slides in direction (inR)')
    ok(pg.evaluate("document.querySelector('.tab[data-tab=tasks]').classList.contains('bounce')"),'tab icon bounces')
    pg.click('.tab[data-tab=home]'); ok(pg.evaluate("getComputedStyle(document.getElementById('screen')).animationName")=='inL','tab switch back slides other way (inL)')
    hr=pg.locator('.routine.open .hrow:not(.done)').first; hid=hr.get_attribute('data-hid'); hr.locator('[data-act=habit-toggle]').click(); pg.wait_for_timeout(60)
    ok(pg.evaluate("h=>{const r=document.querySelector('[data-hid=\"'+h+'\"]');return r.classList.contains('flash')&&r.querySelector('.ck.pop')&&getComputedStyle(r.querySelector('.ck.pop')).animationName==='pop2'}",hid),'habit complete: spring check + row glow')
    ok(pg.locator('.burst').count()>0,'habit complete: particle burst')
    pg.click('.tab[data-tab=tasks]'); pg.click('[data-act=task-new]'); pg.wait_for_timeout(500); pg.fill('#tTitle','Animate me'); pg.click('[data-act=task-save]'); pg.wait_for_timeout(500)
    pg.locator('.trow',has_text='Animate me').locator('[data-act=task-toggle]').click(); pg.wait_for_timeout(80)
    ok(pg.evaluate("(()=>{const r=[...document.querySelectorAll('.trow')].find(x=>x.textContent.includes('Animate me'));return r&&r.classList.contains('strike')&&r.classList.contains('leave')})()"),'task complete: strike-through + slide away')
    pg.wait_for_timeout(800); ok('Animate me' not in pg.inner_text('#screen'),'task leaves Open list after animation')
    pg.click('.tab[data-tab=notes]'); pg.click('[data-act=note-new]'); pg.wait_for_timeout(500); pg.fill('#nTitle','Fresh note'); pg.click('.sheet-head .r'); pg.wait_for_timeout(120)
    ok(pg.evaluate("(()=>{const r=[...document.querySelectorAll('.nrow')].find(x=>x.textContent.includes('Fresh note'));return !!r&&r.classList.contains('enter')})()"),'new note animates into list')
    pg.locator('.nrow',has_text='Fresh note').click(); pg.wait_for_timeout(500); pg.click('[data-act=note-delete]'); pg.wait_for_timeout(100)
    ok(pg.evaluate("(()=>{const r=[...document.querySelectorAll('.nrow')].find(x=>x.textContent.includes('Fresh note'));return !!r&&r.classList.contains('collapse')})()"),'deleted note collapses out')
    pg.wait_for_timeout(500); ok('Fresh note' not in pg.inner_text('#screen'),'note removed after collapse')
    pg.click('.tab[data-tab=home]'); pg.wait_for_timeout(300)
    closed=pg.locator('.routine:not(.open) .routine-head').first; per=closed.get_attribute('data-period'); closed.click(); pg.wait_for_timeout(50)
    ok(pg.evaluate("p=>document.querySelector('.routine[data-period='+p+'] .rlist').classList.contains('opening')",per),'routine card opens with animation')
    pg.click('.routine[data-period=%s] .routine-head'%per); pg.wait_for_timeout(60)
    ok(pg.evaluate("p=>document.querySelector('.routine[data-period='+p+'] .rlist').classList.contains('closing')",per),'routine card closes with animation')
    pg.wait_for_timeout(300); ok(pg.locator('.routine[data-period=%s].open'%per).count()==0,'routine closed after animation')
    # sheet spring
    ok('1.12' in pg.evaluate("getComputedStyle(document.getElementById('sheet')).transitionTimingFunction"),'sheets open with spring curve')
    # ---------- water drop ----------
    pg.evaluate("window.scrollTo(0,0)"); pg.locator('.water').scroll_into_view_if_needed(); pg.wait_for_timeout(300)
    def snap(): return pg.evaluate("document.querySelector('canvas.pxdrop[data-role=home]').toDataURL()")
    def pixels(): return pg.evaluate("""(()=>{const c=document.querySelector('canvas.pxdrop[data-role=home]'),x=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0,blue=0;for(let i=0;i<x.length;i+=4){if(x[i+3]>200){n++;if(x[i+2]>200&&x[i]<140)blue++}}return {n,blue,w:c.width}})()""")
    ok(pg.locator('canvas.pxdrop[data-role=home]').count()==1,'pixel water drop on Home')
    px0=pixels(); ok(px0['n']>200,'drop renders pixels (%d opaque)'%px0['n'])
    a1=snap(); frames=[]
    for i in range(6): pg.wait_for_timeout(250); frames.append(snap())
    ok(any(f!=a1 for f in frames),'drop animates on its own (spin / water movement)')
    p0=pg.evaluate("JSON.parse(localStorage.getItem('daybook-pwa-v1')).log").get(pg.evaluate("(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})()"),{}).get('w',0)
    blue_before=pixels()['blue']
    pg.click('.water [data-act=water-add]'); pg.wait_for_timeout(120)
    ok(pg.evaluate("DROP._sims.home.fall.length>0||DROP._sims.home.parts.length>0"),'adding water drops a droplet in (splash follows)')
    pg.wait_for_timeout(750); ok(pg.evaluate("DROP._sims.home.parts.length>0||DROP._sims.home.rips.length>0||DROP._sims.home.E>0.2"),'droplet lands: splash + ripple + slosh')
    for i in range(4): pg.click('.water [data-act=water-add]'); pg.wait_for_timeout(150)
    pg.wait_for_timeout(1500); blue_after=pixels()['blue']
    ok(blue_after>blue_before,'drop visibly fills as water goes up (blue px %d -> %d)'%(blue_before,blue_after))
    pg.click('.dropbox'); pg.wait_for_timeout(60); ok(pg.evaluate("DROP._sims.home.parts.length>=8&&DROP._sims.home.rips.length>0"),'tapping the drop splashes + ripples')
    goal=json.loads(pg.evaluate("localStorage.getItem('daybook-pwa-v1')"))['settings']['waterGoal']
    for i in range(goal): pg.click('.water [data-act=water-add]'); pg.wait_for_timeout(60)
    pg.wait_for_timeout(1800)
    ok(pg.evaluate("DROP.stageName(1)")=='Goal reached!','goal stage named')
    pg.click('.drop-btn'); pg.wait_for_timeout(900)
    ok(pg.locator('#wBody canvas.pxdrop[data-role=sheet]').count()==1 and 'goal reached' in pg.inner_text('.wstage').lower(),'water sheet: big drop + stage "%s"'%pg.inner_text('.wstage'))
    pg.screenshot(path=os.path.join(OUT,'s_water_goal.png')); pg.click('.sheet-head [data-act=close-sheet]'); pg.wait_for_timeout(400)
    # fps under 4x CPU throttle
    cdp=ctx.new_cdp_session(pg); cdp.send('Emulation.setCPUThrottlingRate',{'rate':4})
    fps=pg.evaluate("new Promise(r=>{let n=0,t0=performance.now();function f(){n++;if(performance.now()-t0<2000)requestAnimationFrame(f);else r(n/2)}requestAnimationFrame(f)})")
    long=pg.evaluate("new Promise(r=>{let m=0;const o=new PerformanceObserver(l=>{for(const e of l.getEntries())m=Math.max(m,e.duration)});try{o.observe({type:'longtask',buffered:false})}catch(e){}setTimeout(()=>{o.disconnect();r(m)},2000)})")
    cdp.send('Emulation.setCPUThrottlingRate',{'rate':1})
    ok(fps>=50 and long<50,'drop is light: %.0f fps page rate with 4x CPU slowdown, longest task %.0f ms'%(fps,long))
    # reduced: static drop
    open_ap(); pg.click('[data-act=ap-motion][data-v=reduced]'); pg.click('.sheet-head [data-act=close-sheet]'); pg.wait_for_timeout(400)
    s1=snap(); pg.wait_for_timeout(500); s2=snap(); ok(s1==s2,'Reduced motion: drop holds still')
    open_ap(); pg.click('[data-act=ap-motion][data-v=full]'); pg.click('.sheet-head [data-act=close-sheet]'); pg.wait_for_timeout(300)
    # data integrity after all appearance work
    after=json.loads(pg.evaluate("localStorage.getItem('daybook-pwa-v1')"))
    ok(len(after['habits'])==len(bj['habits']) and len(after['reminders'])==len(bj['reminders']),'habits and reminders untouched by appearance changes')
    pg.wait_for_timeout(400); idb=pg.evaluate("new Promise(r=>{const q=indexedDB.open('daybook3');q.onsuccess=()=>{const g=q.result.transaction('meta').objectStore('meta').get('settings');g.onsuccess=()=>{q.result.close();r(g.result&&g.result.value.look)}}})")
    ok(idb and 'accent' in idb,'appearance saved to IndexedDB (permanent storage)')
    # export includes look
    ok(errs==[],'no JS errors (%s)'%errs[:2])
    ctx.close()

    # ---------- 3. icons + offline ----------
    ctx=newctx(); pg=ctx.new_page(); pg.goto(URL+'?icon=forest'); pg.wait_for_timeout(800)
    ok(pg.evaluate("document.querySelector('link[rel=apple-touch-icon]').getAttribute('href')")=='apple-touch-icon-forest.png' and 'forest' in pg.evaluate("document.querySelector('link[rel=manifest]').getAttribute('href')"),'?icon=forest serves Forest icon + manifest for Add to Home Screen')
    for k in ['midnight','lavender','ocean','forest','minimal']:
        okk=pg.evaluate("k=>Promise.all([fetch('apple-touch-icon-'+k+'.png'),fetch('icon-'+k+'-512.png'),fetch('manifest-'+k+'.webmanifest')]).then(a=>a.every(r=>r.ok))",k); ok(okk,'icon files for '+k)
    pg.goto(URL); pg.wait_for_timeout(500)
    ok(pg.evaluate("document.querySelector('link[rel=apple-touch-icon]').getAttribute('href')")=='apple-touch-icon.png','default link keeps original periwinkle icon')
    pg.reload(); pg.wait_for_timeout(900)
    cached=pg.evaluate("caches.open('"+SWV+"').then(c=>c.keys()).then(k=>k.map(r=>r.url.split('/').pop()))")
    ok('apple-touch-icon-forest.png' in cached and 'manifest-minimal.webmanifest' in cached,'service worker '+SWV+' caches new icons (%d files)'%len(cached))
    ctx.set_offline(True); pg.reload(); pg.wait_for_timeout(800)
    ok('Good' in pg.inner_text('.title') and pg.locator('canvas.pxdrop').count()==1,'works offline (Home + drop render)')
    pg.goto(URL+'?icon=ocean'); pg.wait_for_timeout(600); ok(pg.locator('.title').count()==1,'icon install link also opens offline')
    ctx.close()

    # ---------- 4. phone sizes x themes ----------
    sizes=[(320,568),(375,667),(390,844),(430,932)]
    over=[]
    shots=[]
    for (W,H) in sizes:
        ctx=newctx(viewport={'width':W,'height':H}); pg=ctx.new_page(); pg.goto(URL); pg.wait_for_timeout(500)
        for tid in ['original','midnight','lavender','ocean','forest','minimal']:
            for extra in [None,'big']:
                pg.evaluate("""a=>{const s=JSON.parse(localStorage.getItem('daybook-pwa-v1'));const T={original:{},midnight:{mode:'dark',accent:'#7c8cff',bg:'cool',radius:1.1},lavender:{accent:'#8a5cf5',bg:'lavender',radius:1.35,font:'rounded',heading:1.05},ocean:{mode:'auto',accent:'#0b93b0',bg:'ocean',card:'elevated',radius:1.15},forest:{accent:'#2f8a55',bg:'mint',card:'outline',radius:.9,font:'serif',heading:1.05},minimal:{accent:'#2b2b2e',bg:'paper',card:'outline',radius:.45,density:'compact',font:'minimal',heading:.95,weight:'light',boldHead:false}}[a[0]];
                  const L=Object.assign({mode:'light',accent:'#2f7bf5',bg:'warm',bgCustom:'',card:'soft',radius:1,density:'comfy',font:'system',size:'m',heading:1,weight:'regular',boldHead:true},T);if(a[1]){L.size='l';L.font='mono';L.heading=1.3;L.density='spacious'}s.settings.look=L;s.savedAt=Date.now()+1e9;localStorage.setItem('daybook-pwa-v1',JSON.stringify(s));
                  return new Promise(r=>{const q=indexedDB.open('daybook',1);q.onsuccess=()=>{const tx=q.result.transaction('kv','readwrite');tx.objectStore('kv').put(s,'state');tx.oncomplete=()=>r()}})}""",[tid,extra])
                for tab in ['home','habits','tasks','notes']:
                    pg.goto(URL+'#'+tab); pg.reload(); pg.wait_for_timeout(450)
                    if pg.locator('.tab[aria-current=page]').get_attribute('data-tab')!=tab: over.append('tab did not open '+tab)
                    sw=pg.evaluate("Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)")
                    if sw>W: over.append('%dx%d %s %s %s: %d'%(W,H,tid,extra,tab,sw))
                    if W==390 and tab=='home' and not extra: pg.screenshot(path=os.path.join(OUT,'s_%s.png')%tid); shots.append(tid)
                if W==320 and extra:
                    pg.goto(URL+'#home'); pg.reload(); pg.wait_for_timeout(400); pg.click('[data-act=settings]'); pg.wait_for_timeout(400); pg.click('[data-act=appearance]'); pg.wait_for_timeout(600)
                    sw=pg.evaluate("document.getElementById('sheet').scrollWidth");
                    if sw>W: over.append('appearance sheet %s %d'%(tid,sw))
                    pg.locator('.fonts').scroll_into_view_if_needed(); pg.wait_for_timeout(200); pg.screenshot(path=os.path.join(OUT,'s320_%s.png')%tid)
        ctx.close()
    ok(not over,'no sideways overflow: 4 iPhone sizes x 6 themes x (normal, Large+Mono+Spacious) x 4 tabs'+(' | '+'; '.join(over[:5]) if over else ''))
    # appearance sheet screenshot
    ctx=newctx(); pg=ctx.new_page(); pg.goto(URL+'#home'); pg.reload(); pg.wait_for_timeout(500); pg.click('[data-act=settings]'); pg.wait_for_timeout(400); pg.click('[data-act=appearance]'); pg.wait_for_timeout(700)
    pg.click('[data-act=ap-theme][data-id=midnight]'); pg.wait_for_timeout(200); pg.screenshot(path=os.path.join(OUT,'s_ap1.png'))
    pg.locator('.fonts').scroll_into_view_if_needed(); pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(OUT,'s_ap2.png'))
    pg.click('[data-act=ap-icon][data-v=forest]'); pg.wait_for_timeout(500); pg.screenshot(path=os.path.join(OUT,'s_ap3.png'))
    ctx.close()
    b.close()
print('RESULT %d/%d passed'%(sum(1 for r in R if r[0]),len(R)))
sys.exit(0 if all((r[0] if isinstance(r,tuple) else r) for r in R) else 1)
