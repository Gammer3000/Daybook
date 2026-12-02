"""Service worker update + offline test.
Serves the OLD live build (1.1.2) from a temp folder, uses it like a person would, then copies the NEW build over it in
place (what a GitHub Pages deploy does) and checks: the installed copy updates itself, data migrates, old caches are
removed, every new file is cached, and Daybook launches offline afterwards.
Usage: python3 tests/test_sw_update.py <old-build-dir> <new-build-dir>   (tests/run_all.sh supplies both)"""
import json, os, re, shutil, socket, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright
OLD, NEW = sys.argv[1], sys.argv[2]
APPV = re.search(r"APP_VERSION='([^']+)'", open(os.path.join(NEW, 'js', 'core.js')).read()).group(1)
SWAPP = re.search(r"const APP = '([^']+)'", open(os.path.join(NEW, 'sw.js')).read()).group(1); SWV = 'daybook-' + SWAPP
LINKV = set(re.findall(r'(?:src|href)="(?:js|css)/[\w.]+\?v=([^"]+)"', open(os.path.join(NEW, 'index.html')).read()))
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
R = []
def ok(c, m): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + m, flush=True)
def copy_build(src, dst):
    for root, dirs, files in os.walk(src):
        dirs[:] = [d for d in dirs if d not in ('.git', 'tests')]
        rel = os.path.relpath(root, src); os.makedirs(os.path.join(dst, rel), exist_ok=True)
        for f in files: shutil.copy2(os.path.join(root, f), os.path.join(dst, rel, f))
ok(SWAPP == APPV and LINKV == {APPV}, 'release versions agree: app %s, service worker %s, index.html links %s' % (APPV, SWAPP, sorted(LINKV)))
site = tempfile.mkdtemp(prefix='daybook-site-'); copy_build(OLD, site)
s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(port)], cwd=site, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
URL = 'http://localhost:%d/' % port; time.sleep(1)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME) if os.path.exists(CHROME) else p.chromium.launch()
        c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, timezone_id='America/Denver')
        pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL); pg.wait_for_timeout(1200); pg.reload(); pg.wait_for_timeout(800)
        v0 = pg.evaluate("caches.keys()")
        ok(pg.evaluate("!!navigator.serviceWorker.controller") and v0 and SWV not in v0, 'older build installed and controlling the page (%s)' % v0)
        pg.click('.tab[data-tab=tasks]'); pg.click('[data-act=task-new]'); pg.wait_for_timeout(450); pg.fill('#tTitle', 'Made in the older build'); pg.click('[data-act=task-save]'); pg.wait_for_timeout(400)
        pg.click('.tab[data-tab=home]'); pg.click('.water [data-act=water-add]'); pg.wait_for_timeout(800)
        copy_build(NEW, site)                                   # deploy the new version over the old one
        pg.reload(); pg.wait_for_timeout(2500); pg.reload(); pg.wait_for_timeout(2000)
        ver = pg.evaluate("typeof APP_VERSION!=='undefined'?APP_VERSION:null"); keys = pg.evaluate("caches.keys()")
        ok(ver == APPV, 'installed copy updated itself to %s after reopening' % ver)
        ok(keys == [SWV], 'old cache removed, one cache left: %s' % keys)
        cached = pg.evaluate("caches.open('%s')" % SWV + ".then(c=>c.keys()).then(k=>k.map(r=>new URL(r.url).pathname))")
        need = ['/css/app.css'] + ['/js/%s.js' % f for f in ['core', 'data', 'store', 'logic', 'render', 'look', 'drop', 'sheets', 'reminders', 'events', 'boot']]
        missing = [n for n in need if n not in cached]
        ok(not missing, 'every split CSS/JS file is cached for offline use (%d files)' % len(cached) + (' missing %s' % missing if missing else ''))
        pg.wait_for_function("typeof store!=='undefined'&&store.mode!=='pending'", timeout=15000)
        st = json.loads(pg.evaluate('JSON.stringify(state)'))
        ok(pg.evaluate('store.mode') == 'v3' and any(t['title'] == 'Made in the older build' for t in st['tasks']), 'data entered in the older build kept through the update')
        c.set_offline(True); pg.reload(); pg.wait_for_timeout(1500)
        st2 = json.loads(pg.evaluate('JSON.stringify(state)'))
        ok(pg.evaluate('APP_VERSION') == APPV and pg.locator('.ring').count() == 1 and any(t['title'] == 'Made in the older build' for t in st2['tasks']), 'launches offline after the update with all data')
        pg.goto(URL + '?icon=forest'); pg.wait_for_timeout(1000)
        ok(pg.locator('.title').count() == 1, 'icon install link also opens offline')
        c.set_offline(False)
        ok(not errs, 'no JavaScript errors during update %s' % errs[:2])
        b.close()
finally:
    srv.terminate(); shutil.rmtree(site, ignore_errors=True)
print('RESULT %d/%d passed' % (sum(R), len(R)))
sys.exit(0 if all(R) else 1)
