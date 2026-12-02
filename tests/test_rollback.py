"""Upgrade and rollback sequence on a copy of real test data, all on ONE web address (like the real site):
1.2.0 -> 1.2.1 -> 1.3 (make layouts + countdowns) -> roll back to 1.2.1 (keep using it) -> 1.3 again.
Each step copies that build over the site folder (what a GitHub Pages deploy does) and reopens the installed app.
Usage: python3 tests/test_rollback.py <1.2.0 dir> <1.2.1 dir> <new dir>   (tests/run_all.sh supplies all three)"""
import json, os, re, shutil, socket, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright
B120, B121, NEW = sys.argv[1:4]
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
FX = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures')
def ver(d): return re.search(r"APP_VERSION='([^']+)'", open(os.path.join(d, 'js', 'core.js')).read()).group(1)
R = []
def ok(c, m): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + m, flush=True)
def copy_build(src, dst):
    for root, dirs, files in os.walk(src):
        dirs[:] = [d for d in dirs if d not in ('.git', 'tests')]
        rel = os.path.relpath(root, src); os.makedirs(os.path.join(dst, rel), exist_ok=True)
        for f in files: shutil.copy(os.path.join(root, f), os.path.join(dst, rel, f))   # fresh timestamps, like a real deploy (an old timestamp would get "304 not modified")
DATA = json.load(open(os.path.join(FX, 'real-1.1.2.json'), encoding='utf-8'))['indexedDB']   # anonymized copy of real 1.1.2 data
PLANT = """f=>new Promise(res=>{localStorage.clear();localStorage.setItem('daybook-pwa-v1',JSON.stringify(f));
  const q=indexedDB.open('daybook',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');
  q.onsuccess=()=>{const tx=q.result.transaction('kv','readwrite');tx.objectStore('kv').put(f,'state');tx.oncomplete=()=>{q.result.close();res()}}})"""
RECS = """()=>new Promise(r=>{const q=indexedDB.open('daybook3');q.onsuccess=()=>{const g=q.result.transaction('records').objectStore('records').getAll();g.onsuccess=()=>{q.result.close();r(g.result)}}})"""
site = tempfile.mkdtemp(prefix='daybook-rollback-'); copy_build(B120, site)
open(os.path.join(site, 'blank.html'), 'w').write('<!doctype html><title>blank</title>')
s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=site, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
URL = 'http://localhost:%d/' % port; time.sleep(1)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME) if os.path.exists(CHROME) else p.chromium.launch()
        c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, timezone_id='America/Denver', accept_downloads=True)
        pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        def settle(): pg.wait_for_function("typeof store!=='undefined'&&store.mode!=='pending'", timeout=20000); pg.wait_for_timeout(400)
        def J(e): return json.loads(pg.evaluate('JSON.stringify(' + e + ')'))
        def flush(): pg.evaluate('saveIDB()'); pg.wait_for_timeout(400)
        def deploy(build):
            want = ver(build); copy_build(build, site)
            for _ in range(5):
                pg.reload(); pg.wait_for_timeout(1500)
                if pg.evaluate("typeof APP_VERSION!=='undefined'?APP_VERSION:null") == want: break
            settle(); got = pg.evaluate('APP_VERSION')
            if got != want: print('  got', got, pg.evaluate('caches.keys()'), pg.evaluate("[...document.scripts].map(s=>s.src).filter(Boolean)[0]"))
            return got == want
        def live(recs, t): return [r for r in recs if r['type'] == t and not r.get('deletedAt')]

        pg.goto(URL + 'blank.html'); pg.evaluate(PLANT, DATA); pg.goto(URL); settle(); pg.reload(); settle()
        ok(pg.evaluate('APP_VERSION') == ver(B120) and pg.evaluate('store.mode') == 'v3', 'step 1: %s opens the copied real data and moves it to the new store' % ver(B120))
        n_tasks = len(DATA['tasks']); n_habits = len(DATA['habits'])
        pg.evaluate("state.tasks.push({id:'rbA',title:'Made in 1.2.0',priority:'medium',due:'',time:'',remind:false,category:'School',done:false,doneAt:0});persist()"); flush()

        ok(deploy(B121), 'step 2: updated to %s' % ver(B121))
        ok(len(J('state.tasks')) == n_tasks + 1 and len(J('state.habits')) == n_habits, '1.2.1 has every task and habit')

        ok(deploy(NEW), 'step 3: updated to %s' % ver(NEW))
        ok(J('activeLayout().name') == 'Classic' and len(J('state.tasks')) == n_tasks + 1, '1.3 opens on Classic with all data')
        pg.evaluate("""()=>{const cl=activeLayout();cl.widgets.find(w=>w.kind==='quote').hidden=true;
          const pl=layoutFromBuiltin('planner');pl.name='My planner';state.layouts.push(pl);
          state.countdowns.push({id:'cdTrip',title:'Trip',date:'2027-06-01',time:'',color:'teal'});
          pl.widgets.filter(w=>w.kind==='countdown')[0].settings.cd='cdTrip';
          state.settings.dashboard.activeLayoutId=pl.id;persist();renderAll()}"""); flush()
        L3 = J('state.layouts'); C3 = J('state.countdowns'); A3 = J('state.settings.dashboard')
        r3 = pg.evaluate(RECS); ok(len(live(r3, 'layout')) == 2 and len(live(r3, 'countdown')) == 1, '1.3 saved 2 layouts and 1 countdown as records')

        ok(deploy(B121), 'step 4: rolled back to %s (the rollback-v1.2.1 build)' % ver(B121))
        ok(pg.locator('.ring').count() == 1 and pg.locator('.dash-edit-btn').count() == 0 and not errs, '1.2.1 shows its normal Home, no errors %s' % errs[:2])
        pg.evaluate("""()=>{state.tasks.push({id:'rbB',title:'Made after rollback',priority:'low',due:'',time:'',remind:false,category:'School',done:false,doneAt:0});
          state.tasks.find(t=>t.id==='rbA').done=true;state.habits[0].name='Renamed in 1.2.1';persist()}""")
        pg.click('.water [data-act=water-add]'); pg.wait_for_timeout(300); flush()
        pg.evaluate("autoBackup&&autoBackup()"); pg.wait_for_timeout(500)
        r4 = pg.evaluate(RECS)
        ok(live(r4, 'layout') == live(r3, 'layout') and live(r4, 'countdown') == live(r3, 'countdown'), 'using 1.2.1 left the layout and countdown records untouched (nothing deleted or rewritten)')
        ok(bool(J("store.foreign")), '1.2.1 counted the dashboard records as kept-unknown types: %s' % J('store.foreign'))
        water4 = pg.evaluate('dayRec().w||0')

        ok(deploy(NEW), 'step 5: updated to %s again' % ver(NEW))
        ok(J('state.layouts') == L3 and J('state.countdowns') == C3 and J('state.settings.dashboard') == A3, 'dashboard back exactly as left: both layouts, edits, countdown and the active layout')
        ok(J('activeLayout().name') == 'My planner' and 'Trip' in pg.inner_text('#screen'), 'opens on "My planner" with the Trip countdown showing')
        t = J('state.tasks'); h = J('state.habits')
        ok(any(x['id'] == 'rbB' for x in t) and [x for x in t if x['id'] == 'rbA'][0]['done'] and h[0]['name'] == 'Renamed in 1.2.1' and pg.evaluate('dayRec().w||0') == water4,
           'changes made while rolled back are all there (new task, completed task, renamed habit, water)')
        ok(len(t) == n_tasks + 2 and len(h) == n_habits, 'no tasks or habits lost or duplicated (%d tasks, %d habits)' % (len(t), len(h)))
        ok(not errs, 'no JavaScript errors in the whole sequence %s' % errs[:2])
        b.close()
finally:
    srv.terminate()
print('RESULT %d/%d passed' % (sum(R), len(R)))
sys.exit(0 if all(R) else 1)
