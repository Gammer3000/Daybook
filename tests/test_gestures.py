"""Real touch input: swipe scrolling (page and sheets) and two-finger pinch zoom.
Run via tests/run_all.sh, or: DAYBOOK_URL=http://localhost:8765/ python3 tests/test_gestures.py"""
import os, sys
URL = os.environ.get('DAYBOOK_URL', 'http://localhost:8765/')
ORIGIN = URL.rstrip('/').rsplit('/', 0)[0] if False else '/'.join(URL.split('/')[:3])
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
OUT = os.environ.get('DAYBOOK_OUT', '/tmp/daybook-test-out'); os.makedirs(OUT, exist_ok=True)
import sys
from playwright.sync_api import sync_playwright
def drag(cdp,x,y0,y1,steps=12):
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y0}]})
    for i in range(1,steps+1): cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x,'y':y0+(y1-y0)*i/steps}]})
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
def pinch(cdp,cx,cy,d0,d1,steps=12):
    pts=lambda d:[{'x':cx-d,'y':cy,'id':0},{'x':cx+d,'y':cy,'id':1}]
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':pts(d0)})
    for i in range(1,steps+1): cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':pts(d0+(d1-d0)*i/steps)})
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
R=[]
def ok(c,m): R.append(bool(c)); print(('PASS ' if c else 'FAIL ')+m)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME)
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=3,is_mobile=True,has_touch=True)
    pg=ctx.new_page(); pg.goto(URL); pg.wait_for_timeout(700); cdp=ctx.new_cdp_session(pg)
    y0=pg.evaluate('scrollY'); drag(cdp,195,700,250); pg.wait_for_timeout(500); ok(pg.evaluate('scrollY')>y0+150,'finger swipe scrolls page (%d -> %d)'%(y0,pg.evaluate('scrollY')))
    pg.evaluate('scrollTo(0,0)'); pg.wait_for_timeout(200)
    pg.locator('[data-act=settings]').tap(); pg.wait_for_timeout(500); pg.locator('[data-act=appearance]').tap(); pg.wait_for_timeout(900)
    s0=pg.evaluate("document.getElementById('apBody').scrollTop"); drag(cdp,195,700,300); pg.wait_for_timeout(500)
    s1=pg.evaluate("document.getElementById('apBody').scrollTop"); ok(s1>s0+100,'finger swipe scrolls inside Appearance sheet (%d -> %d)'%(s0,s1))
    pg.locator('.sheet-head [data-act=close-sheet]').tap(); pg.wait_for_timeout(500)
    pinch(cdp,195,420,40,160); pg.wait_for_timeout(600); sc=pg.evaluate('visualViewport.scale'); ok(sc>1.3,'two-finger pinch zooms in (scale %.2f)'%sc)
    b.close()
print('RESULT %d/%d passed'%(sum(R),len(R)))
sys.exit(0 if all((r[0] if isinstance(r,tuple) else r) for r in R) else 1)
