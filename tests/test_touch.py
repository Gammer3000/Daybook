"""No double-tap zoom; every control uses touch-action: manipulation; pinch-zoom stays available.
Run via tests/run_all.sh, or: DAYBOOK_URL=http://localhost:8765/ python3 tests/test_touch.py"""
import os, sys
URL = os.environ.get('DAYBOOK_URL', 'http://localhost:8765/')
ORIGIN = URL.rstrip('/').rsplit('/', 0)[0] if False else '/'.join(URL.split('/')[:3])
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
OUT = os.environ.get('DAYBOOK_OUT', '/tmp/daybook-test-out'); os.makedirs(OUT, exist_ok=True)
from playwright.sync_api import sync_playwright
R=[]
def ok(c,m): R.append(bool(c)); print(('PASS ' if c else 'FAIL ')+m, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME)
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=3,is_mobile=True,has_touch=True)
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(700)
    vp=pg.get_attribute('meta[name=viewport]','content')
    ok(vp=='width=device-width, initial-scale=1, viewport-fit=cover','viewport: '+vp)
    ok('user-scalable' not in vp and 'maximum-scale' not in vp,'pinch-zoom not disabled (no user-scalable/maximum-scale)')
    SEL="button,a,input,select,textarea,label,canvas,[data-act],[role=button]"
    def audit():
        return pg.evaluate("""s=>{const bad=[];for(const e of document.querySelectorAll(s)){if(e.closest('[data-grip]'))continue;const t=getComputedStyle(e).touchAction;if(t!=='manipulation')bad.push(e.tagName+'.'+e.className+'='+t)}return bad}""",SEL)
    def tap_twice(sel):
        box=pg.locator(sel).first.bounding_box(); x,y=box['x']+box['width']/2,box['y']+box['height']/2
        pg.touchscreen.tap(x,y); pg.wait_for_timeout(120); pg.touchscreen.tap(x,y); pg.wait_for_timeout(350)
    def scale(): return pg.evaluate("visualViewport.scale")
    ok(pg.evaluate("['html','body'].every(s=>getComputedStyle(document.querySelector(s)).touchAction==='manipulation')"),'html + body use manipulation (pinch and scroll allowed, double-tap zoom off)')
    for tab in ['home','habits','tasks','notes']:
        pg.click('.tab[data-tab=%s]'%tab); pg.wait_for_timeout(350); bad=audit(); ok(not bad,'%s: every interactive element is manipulation %s'%(tab,bad[:3]))
    pg.click('.tab[data-tab=home]'); pg.wait_for_timeout(300)
    # repeated taps register every time and never zoom
    w0=int(pg.inner_text('.water-main b').split()[0])
    tap_twice('.water [data-act=water-add]')
    w1=int(pg.inner_text('.water-main b').split()[0]); ok(w1==w0+2 and scale()==1,'double-tap + button adds 2 glasses, zoom %.2f'%scale())
    for i in range(6): pg.locator('.water [data-act=water-add]').tap(); pg.wait_for_timeout(70)
    ok(int(pg.inner_text('.water-main b').split()[0])==w1+6 and scale()==1,'6 rapid taps all count, no zoom')
    tap_twice('.dropbox'); ok(scale()==1,'double-tap water drop: no zoom')
    tap_twice('.eyebrow'); ok(scale()==1,'double-tap plain text: no zoom')
    for t in ['habits','tasks','notes','home']:
        tap_twice('.tab[data-tab=%s]'%t); ok(pg.locator('.tab[aria-current=page]').get_attribute('data-tab')==t and scale()==1,'double-tap %s tab: works, no zoom'%t)
    hr=pg.locator('.routine.open .hrow').first; hid=hr.get_attribute('data-hid')
    tap_twice('.routine.open .hrow[data-hid="%s"] [data-act=habit-toggle]'%hid)
    ok(scale()==1 and pg.locator('.hrow[data-hid="%s"]'%hid).first.count()==1,'double-tap habit: toggles on/off, no zoom')
    # sheets: settings + appearance controls
    pg.locator('[data-act=settings]').tap(); pg.wait_for_timeout(500); ok(not audit(),'Settings sheet controls are manipulation')
    pg.locator('[data-act=appearance]').tap(); pg.wait_for_timeout(800); ok(not audit(),'Appearance sheet controls are manipulation')
    tap_twice('[data-act=ap-mode][data-v=dark]'); ok(scale()==1 and pg.locator('[data-act=ap-mode][data-v=dark]').get_attribute('aria-pressed')=='true','double-tap Appearance option: selects, no zoom')
    pg.locator('.sheet-head [data-act=close-sheet]').tap(); pg.wait_for_timeout(500)
    # drag grip keeps its own gesture
    pg.click('.tab[data-tab=habits]'); pg.wait_for_timeout(300); pg.click('[data-act=habit-editmode]'); pg.wait_for_timeout(300)
    ok(pg.evaluate("getComputedStyle(document.querySelector('[data-grip]')).touchAction")=='none','habit drag handle keeps touch-action:none for reordering')
    ok(not errs,'no JS errors')
    b.close()
print('RESULT %d/%d passed'%(sum(R),len(R)))
sys.exit(0 if all((r[0] if isinstance(r,tuple) else r) for r in R) else 1)
