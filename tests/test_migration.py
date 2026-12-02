"""Phase 1 data safety suite: migration from 1.0 / 1.1 / 1.1.2 data, backups, restore round-trips, failure handling.
Every fixture is planted exactly as the old version stored it (localStorage + IndexedDB "daybook"), then Daybook loads.
Run: DAYBOOK_URL=http://localhost:8765/ python3 tests/test_migration.py   (tests/run_all.sh does this for you)"""
import json, os, sys, time, copy
from playwright.sync_api import sync_playwright
URL = os.environ.get('DAYBOOK_URL', 'http://localhost:8765/'); BLANK = URL + 'tests/blank.html'
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome'); FX = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures')
R = []
def ok(c, m): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + m, flush=True)
def load(name): return json.load(open(os.path.join(FX, name), encoding='utf-8'))
def valid(s): return isinstance(s, dict) and isinstance(s.get('settings'), dict) and all(isinstance(s.get(k), list) for k in ('habits', 'tasks', 'notes')) and isinstance(s.get('log'), dict)
def original_of(fx):
    """The copy 1.1.2 itself would use: IndexedDB unless localStorage is newer."""
    raw = fx['localStorage'].get('daybook-pwa-v1'); idb = fx['indexedDB']
    try: ls = json.loads(raw) if raw else None
    except Exception: ls = None
    if valid(idb) and (not valid(ls) or (idb.get('savedAt') or 0) >= (ls.get('savedAt') or 0)): return idb, 'indexedDB'
    return ls, 'localStorage'
MIGRATE_ADDS = {'habits': {'remind', 'time'}, 'tasks': {'remind', 'time'}}
def lossless(O, S):
    """Every value in the original must be in the migrated state, unchanged. Daybook may only ADD the defaults migrate() adds."""
    bad = []
    for c in ('habits', 'tasks', 'notes', 'reminders'):
        if c not in O: continue
        if len(O[c]) != len(S[c]): bad.append('%s count %d -> %d' % (c, len(O[c]), len(S[c]))); continue
        for i, (o, s) in enumerate(zip(O[c], S[c])):
            if not isinstance(o, dict):
                if o != s: bad.append('%s[%d] changed' % (c, i))
                continue
            for k, v in o.items():
                if k not in s or s[k] != v: bad.append('%s[%d].%s changed' % (c, i, k))
            extra = set(s) - set(o) - MIGRATE_ADDS.get(c, set())
            if extra: bad.append('%s[%d] gained %s' % (c, i, sorted(extra)))
    if 'folders' in O and O['folders'] != S['folders']: bad.append('folders changed')
    for d, v in O['log'].items():
        if S['log'].get(d) != v: bad.append('day %s changed or missing' % d)
    for k, v in O['settings'].items():
        if k == 'look': continue
        if S['settings'].get(k) != v: bad.append('settings.%s changed' % k)
    for k, v in (O['settings'].get('look') or {}).items():
        if S['settings']['look'].get(k) != v: bad.append('look.%s changed' % k)
    for k, v in O.items():
        if k not in ('habits', 'tasks', 'notes', 'folders', 'reminders', 'log', 'settings', 'savedAt') and S.get(k) != v: bad.append('top-level %s changed' % k)
    return bad
def strip(s): s = copy.deepcopy(s); s.pop('savedAt', None); return s

PLANT = """f=>new Promise((res,rej)=>{localStorage.clear();for(const k in f.ls){if(f.ls[k]!=null)localStorage.setItem(k,f.ls[k])}
  const wipe=n=>new Promise(r=>{const d=indexedDB.deleteDatabase(n);d.onsuccess=d.onerror=d.onblocked=()=>r()});
  Promise.all([wipe('daybook3'),wipe('daybook')]).then(()=>{if(f.idb==null)return res();
    const q=indexedDB.open('daybook',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');
    q.onsuccess=()=>{const tx=q.result.transaction('kv','readwrite');tx.objectStore('kv').put(f.idb,'state');tx.oncomplete=()=>{q.result.close();res()};tx.onerror=()=>rej(tx.error)}})})"""
OLD_IDB = """()=>new Promise(r=>{const q=indexedDB.open('daybook',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').get('state');g.onsuccess=()=>{q.result.close();r(g.result===undefined?null:g.result)}}})"""
V3 = """name=>new Promise(r=>{const q=indexedDB.open('daybook3');q.onsuccess=()=>{const db=q.result;if(!db.objectStoreNames.contains(name)){db.close();return r(null)}
  const g=db.transaction(name).objectStore(name).getAll();g.onsuccess=()=>{db.close();r(g.result)}}})"""
def plant(pg, ls, idb): pg.goto(BLANK); pg.evaluate(PLANT, {'ls': ls, 'idb': idb})
def settle(pg, t=20000):
    pg.wait_for_function("typeof store!=='undefined'&&store.mode!=='pending'", timeout=t); pg.wait_for_timeout(300)
def state(pg): return json.loads(pg.evaluate('JSON.stringify(state)'))
def meta(pg):
    rows = pg.evaluate(V3, 'meta') or []; return {m['key']: m['value'] for m in rows}
def backups(pg): return {b['id']: b for b in (pg.evaluate(V3, 'backups') or [])}
def flush(pg): pg.evaluate("saveIDB()"); pg.wait_for_timeout(350)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME) if os.path.exists(CHROME) else p.chromium.launch()
    def ctx(**kw):
        a = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, accept_downloads=True, timezone_id='America/Denver'); a.update(kw)
        return b.new_context(**a)
    exports = {}
    # ================= 1. every fixture migrates losslessly =================
    for name in ['real-1.0.0.json', 'real-1.1.0.json', 'real-1.1.2.json', 'unusual.json', 'oldest-shape.json', 'large.json']:
        fx = load(name); O, src = original_of(fx); tag = name.replace('.json', '')
        c = ctx(); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        plant(pg, fx['localStorage'], fx['indexedDB'])
        t0 = time.time(); pg.goto(URL); settle(pg, 60000); took = time.time() - t0
        M = meta(pg); rep = M.get('migration') or {}
        ok(pg.evaluate('store.mode') == 'v3' and M.get('schema') == 3 and rep.get('verified') and rep.get('from') == src,
           '%s: migrated and verified from %s (%.1fs, %s records, %s days)' % (tag, src, took, (rep.get('counts') or {}).get('records'), (rep.get('counts') or {}).get('days')))
        S = state(pg); bad = lossless(O, S)
        ok(not bad, '%s: nothing lost or changed (%d habits, %d tasks, %d notes, %d days)' % (tag, len(O['habits']), len(O['tasks']), len(O['notes']), len(O['log'])) + (' | ' + '; '.join(bad[:5]) if bad else ''))
        B = backups(pg)
        ok('pre-v3' in B and json.loads(B['pre-v3']['data']) == O, '%s: pre-upgrade backup is the original, exactly' % tag)
        ok(pg.evaluate(OLD_IDB) == fx['indexedDB'], '%s: original IndexedDB copy untouched' % tag)
        oldest = min(O['log']) if O['log'] else None
        ok(oldest is None or oldest in S['log'], '%s: oldest day kept (%s)' % (tag, oldest))
        pg.reload(); settle(pg); S2 = state(pg)
        ok(strip(S2) == strip(S), '%s: same data after reopening' % tag)
        ok((meta(pg).get('migration') or {}).get('startedAt') == rep.get('startedAt'), '%s: no second migration on reopen' % tag)
        if name == 'large.json':
            cdp = c.new_cdp_session(pg); cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
            ms = pg.evaluate("(()=>{state.tasks[0].title+=' edited';const t=performance.now();const w=saveIDB();return w.then(()=>performance.now()-t)})()")
            t1 = time.time(); pg.reload(); settle(pg, 60000); boot = time.time() - t1
            cdp.send('Emulation.setCPUThrottlingRate', {'rate': 1})
            ok(ms < 1500 and boot < 15, 'large: saving one edit takes %.0f ms, reopening %.1fs (4x slower CPU)' % (ms, boot))
            ok(state(pg)['tasks'][0]['title'].endswith(' edited'), 'large: the edit was saved')
        if name.startswith('real-'):
            exports[tag] = fx['exportFile']
            # everyday edits after the upgrade
            pg.click('.tab[data-tab=tasks]'); pg.click('[data-act=task-new]'); pg.wait_for_timeout(450); pg.fill('#tTitle', 'Made after upgrade'); pg.click('[data-act=task-save]'); pg.wait_for_timeout(400)
            pg.click('.tab[data-tab=notes]'); pg.locator('.nrow', has_text='Ideas').click(); pg.wait_for_timeout(500); pg.click('[data-act=note-delete]'); pg.wait_for_timeout(900)
            pg.click('.tab[data-tab=home]'); pg.locator('.routine.open .hrow:not(.done) [data-act=habit-toggle]').first.click(); pg.wait_for_timeout(300)
            flush(pg); pg.reload(); settle(pg); S3 = state(pg)
            recs = pg.evaluate(V3, 'records'); dead = [r for r in recs if r['deletedAt']]
            ok(any(t['title'] == 'Made after upgrade' for t in S3['tasks']) and not any(n['title'] == 'Ideas' for n in S3['notes']), '%s: new task and note delete persist' % tag)
            ok(any(r['type'] == 'note' and r['data'].get('title') == 'Ideas' for r in dead), '%s: deleted note kept as a marked record (for Recently Deleted)' % tag)
            ok(pg.evaluate(OLD_IDB) == fx['indexedDB'], '%s: original still untouched after edits' % tag)
            # one-tap restore of the pre-upgrade copy
            pg.click('[data-act=settings]'); pg.wait_for_timeout(450); pg.click('[data-act=backups]'); pg.wait_for_timeout(900)
            btn = pg.locator('[data-act=bk-restore][data-id="pre-v3"]'); btn.click(); btn.click(); pg.wait_for_timeout(900)
            flush(pg); S4 = state(pg); bad = lossless(O, S4)
            ok(not bad and not any(t['title'] == 'Made after upgrade' for t in S4['tasks']), '%s: restoring the pre-upgrade backup brings back the original exactly' % tag + (' | ' + '; '.join(bad[:4]) if bad else ''))
            ok(any(k.startswith('pre-restore-') for k in backups(pg)), '%s: restore saved a copy of the data it replaced' % tag)
            pg.reload(); settle(pg); ok(not lossless(O, state(pg)), '%s: restored data survives reopening' % tag)
            # export -> import round trip into a brand-new install
            pg.click('[data-act=settings]'); pg.wait_for_timeout(450)
            with pg.expect_download() as dl: pg.click('[data-act=export]')
            exp = open(dl.value.path(), encoding='utf-8').read(); E = json.loads(exp)
            ok(E.get('app') == 'Daybook' and E.get('format') == 2 and valid(E.get('state')), '%s: export keeps the 1.x file format (old versions can read it)' % tag)
            c2 = ctx(); p2 = c2.new_page(); p2.goto(URL); settle(p2)
            path = '/tmp/daybook-roundtrip-%s.json' % tag; open(path, 'w', encoding='utf-8').write(exp)
            p2.click('[data-act=settings]'); p2.wait_for_timeout(450); p2.set_input_files('#importFile', path); p2.wait_for_timeout(1200); flush(p2)
            p2.reload(); settle(p2)
            ok(strip(state(p2)) == strip(E['state']), '%s: export then import gives identical data' % tag)
            c2.close()
        ok(not errs, '%s: no JavaScript errors %s' % (tag, errs[:2]))
        c.close()
    # ================= 2. old export files restore into 1.2 =================
    for tag, exp in exports.items():
        c = ctx(); pg = c.new_page(); pg.goto(URL); settle(pg)
        path = '/tmp/daybook-oldexport-%s.json' % tag; open(path, 'w', encoding='utf-8').write(exp)
        pg.click('[data-act=settings]'); pg.wait_for_timeout(450); pg.set_input_files('#importFile', path); pg.wait_for_timeout(1200); flush(pg); pg.reload(); settle(pg)
        bad = lossless(json.loads(exp)['state'], state(pg)); ok(not bad, '%s export file restores into 1.2 losslessly' % tag + (' | ' + '; '.join(bad[:4]) if bad else ''))
        c.close()
    base = load('real-1.1.2.json'); O = base['indexedDB']
    # ================= 3. which copy is the original =================
    newer = copy.deepcopy(O); newer['savedAt'] = O['savedAt'] + 5000; newer['tasks'].insert(0, {'id': 'lsonly', 'title': 'Only in localStorage', 'priority': 'low', 'due': '', 'time': '', 'remind': False, 'category': 'School', 'done': False, 'doneAt': 0})
    c = ctx(); pg = c.new_page(); plant(pg, {'daybook-pwa-v1': json.dumps(newer)}, O); pg.goto(URL); settle(pg); B = backups(pg)
    ok(meta(pg)['migration']['from'] == 'localStorage' and not lossless(newer, state(pg)) and json.loads(B['pre-v3']['data']) == newer and json.loads(B['pre-v3-other']['data']) == O,
       'localStorage newer than IndexedDB: newer copy migrated, BOTH copies backed up')
    c.close()
    c = ctx(); pg = c.new_page(); plant(pg, {'daybook-pwa-v1': '{this is not json'}, O); pg.goto(URL); settle(pg)
    ok(pg.evaluate('store.mode') == 'v3' and not lossless(O, state(pg)), 'corrupted localStorage copy: the IndexedDB copy is migrated')
    c.close()
    c = ctx(); pg = c.new_page(); plant(pg, {}, O); pg.goto(URL); settle(pg)
    ok(pg.evaluate('store.mode') == 'v3' and not lossless(O, state(pg)), 'IndexedDB copy only (localStorage cleared): migrated')
    c.close()
    c = ctx(); pg = c.new_page(); plant(pg, {}, None); pg.goto(URL); settle(pg)
    ok(meta(pg)['migration']['from'] == 'new install' and 'pre-v3' not in backups(pg) and len(state(pg)['habits']) == 22, 'brand-new install: starter data, no migration backup needed')
    c.close()
    # ================= 4. failure handling =================
    BREAK_PUT = """(()=>{const P=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(){if(this.name==='records'&&this.transaction.db.name==='daybook3')throw new DOMException('test: disk full','QuotaExceededError');return P.apply(this,arguments)}})()"""
    c = ctx(); pg = c.new_page(); plant(pg, {'daybook-pwa-v1': json.dumps(O)}, O)
    bp = c.new_page(); bp.add_init_script(BREAK_PUT); bp.goto(URL); settle(bp)
    info = json.loads(bp.evaluate("localStorage.getItem('daybook3-migration')") or '{}')
    ok(bp.evaluate('store.mode') == 'legacy' and info.get('fails') == 1, 'write failure during migration: Daybook falls back to the 1.1.2 storage (error recorded: %s)' % info.get('lastError'))
    ok(not lossless(O, state(bp)) and bp.locator('.ring').count() == 1, 'write failure: all data still shown, app usable')
    ok(meta(bp).get('schema') is None and not (bp.evaluate(V3, 'records') or []), 'write failure: half-written new store cleared, no switch-over')
    ok(bp.evaluate(OLD_IDB) == O, 'write failure: original untouched')
    bp.click('.tab[data-tab=tasks]'); bp.click('[data-act=task-new]'); bp.wait_for_timeout(450); bp.fill('#tTitle', 'Saved while in fallback'); bp.click('[data-act=task-save]'); bp.wait_for_timeout(400); flush(bp)
    ok(bp.evaluate(OLD_IDB) == O and json.loads(bp.evaluate("localStorage.getItem('daybook-pwa-v1')")) == O, 'fallback mode: changes go to separate fallback copies; both original copies stay untouched')
    bp.close(); pg.goto(URL); settle(pg)
    S = state(pg); B = backups(pg)
    ok(pg.evaluate('store.mode') == 'v3' and meta(pg)['migration']['verified'] and any(t['title'] == 'Saved while in fallback' for t in S['tasks']), 'next launch retries, migrates, and keeps the change made in fallback')
    ok(json.loads(B['pre-v3']['data']) == O and 'pre-v3-fallback' in B, 'after the retry: untouched original AND the fallback copy are both backed up')
    c.close()
    BREAK_READ = """(()=>{const G=IDBObjectStore.prototype.getAll,D=Object.getOwnPropertyDescriptor(IDBRequest.prototype,'result');IDBObjectStore.prototype.getAll=function(){const r=G.apply(this,arguments);
      if(this.name==='records'&&this.transaction.db.name==='daybook3')Object.defineProperty(r,'result',{get(){const v=D.get.call(r);return Array.isArray(v)?v.slice(0,-1):v}});return r}})()"""
    c = ctx(); pg = c.new_page(); plant(pg, {'daybook-pwa-v1': json.dumps(O)}, O); pg.add_init_script(BREAK_READ); pg.goto(URL); settle(pg)
    info = json.loads(pg.evaluate("localStorage.getItem('daybook3-migration')") or '{}')
    ok(pg.evaluate('store.mode') == 'legacy' and 'mismatch' in (info.get('lastError') or '') and pg.evaluate(OLD_IDB) == O, 'read-back missing one record: verification catches it, no switch-over (%s)' % info.get('lastError'))
    c.close()
    c = ctx(); pg = c.new_page(); plant(pg, {'daybook-pwa-v1': json.dumps(O)}, O)
    pg.evaluate("""()=>new Promise(r=>{const q=indexedDB.open('daybook3',1);q.onupgradeneeded=()=>{const db=q.result;db.createObjectStore('records',{keyPath:'id'});db.createObjectStore('days',{keyPath:'date'});db.createObjectStore('meta',{keyPath:'key'});db.createObjectStore('backups',{keyPath:'id'}).createIndex('created','created');db.createObjectStore('files',{keyPath:'id'});const s=q.transaction.objectStore('records');s.createIndex('type','type');s.createIndex('parentId','parentId');s.createIndex('deletedAt','deletedAt');s.createIndex('savedAt','savedAt')};
      q.onsuccess=()=>{const tx=q.result.transaction('records','readwrite');tx.objectStore('records').put({id:'task:junk',type:'task',order:0,data:{id:'junk',title:'half-written'}});tx.oncomplete=()=>{q.result.close();r()}}})""")
    pg.goto(URL); settle(pg)
    ok(pg.evaluate('store.mode') == 'v3' and not any(t.get('id') == 'junk' for t in state(pg)['tasks']) and not lossless(O, state(pg)), 'interrupted earlier migration: leftovers cleared, migration redone cleanly')
    # ================= 5. broken link repair =================
    trips = [r for r in pg.evaluate(V3, 'records') if r['type'] == 'folder' and r['data']['name'] == 'Trips "2027"'][0]
    pg.evaluate("id=>new Promise(r=>{const q=indexedDB.open('daybook3');q.onsuccess=()=>{const tx=q.result.transaction('records','readwrite');tx.objectStore('records').delete(id);tx.oncomplete=()=>{q.result.close();r()}}})", trips['id'])
    pg.evaluate("localStorage.removeItem('daybook-pwa-v1')"); pg.reload(); settle(pg)
    g = [n for n in state(pg)['notes'] if n['title'] == 'Grocery list'][0]; rep = meta(pg).get('repairs') or []
    ok(g['folder'] == 'Personal' and any('Grocery' in json.dumps(x) or 'missing' in x['what'] for x in rep), 'note whose folder record vanished: moved to first folder, repair logged')
    c.close()
    # ================= 6. history never pruned; daily backups keep 7 =================
    U = load('unusual.json')['indexedDB']
    c = ctx(); pg = c.new_page(); pg.clock.install(time='2026-11-29T08:00:00-07:00'); plant(pg, {'daybook-pwa-v1': json.dumps(U)}, U); pg.goto(URL); settle(pg)
    for i in range(1, 10):
        pg.clock.set_fixed_time('2026-%s T09:00:00-07:00'.replace(' ', '') % ('11-%02d' % (28 + i) if 28 + i <= 30 else '12-%02d' % (28 + i - 30))); pg.reload(); settle(pg)
    S = state(pg); B = backups(pg); autos = sorted(k for k in B if k.startswith('auto-'))
    ok('2019-01-01' in S['log'] and S['log']['2019-01-01'] == U['log']['2019-01-01'] and not lossless(U, S), 'after 9 more days: 2019 history still complete (1.1.2 would have deleted it)')
    ok(len(autos) == 7 and 'pre-v3' in B and autos[-1] == 'auto-2026-12-07', 'daily automatic backups: newest 7 kept, original kept (%s … %s)' % (autos[0] if autos else '-', autos[-1] if autos else '-'))
    c.close()
    # ================= 7. Erase all, with Undo =================
    c = ctx(); pg = c.new_page(); plant(pg, {'daybook-pwa-v1': json.dumps(O)}, O); pg.goto(URL); settle(pg)
    pg.click('[data-act=settings]'); pg.wait_for_timeout(450); pg.click('#eraseBtn'); pg.click('#eraseBtn'); pg.wait_for_timeout(1200)
    names = pg.evaluate("indexedDB.databases().then(a=>a.map(d=>d.name))"); B = backups(pg)
    ok('daybook' not in names and not B and len(state(pg)['habits']) == 22 and meta(pg).get('schema') == 3, 'Erase all: old copy, backups and data gone; fresh start saved')
    pg.click('#toast [data-act=undo]'); pg.wait_for_timeout(500); flush(pg); pg.reload(); settle(pg)
    ok(not lossless(O, state(pg)), 'Erase all: Undo brings everything back')
    c.close()
    # ================= 8. safe start =================
    c = ctx(); pg = c.new_page(); plant(pg, {'daybook-pwa-v1': json.dumps(O)}, O); pg.goto(URL); settle(pg); flush(pg)
    pg.goto(BLANK); pg.evaluate("localStorage.setItem('daybook-test-crash','1')"); pg.goto(URL); pg.wait_for_timeout(800)
    ok(pg.locator('text=Daybook couldn’t start').count() == 1, 'start-up crash shows the safe-start screen, not a blank page')
    with pg.expect_download() as dl: pg.click('#ssExport')
    rescue = json.loads(open(dl.value.path(), encoding='utf-8').read())
    ok(len(rescue['daybook3']['records']['values']) > 30 and 'daybook-pwa-v1' in rescue['localStorage'], 'safe start: Export saves every record and the raw copies')
    alt = copy.deepcopy(O); alt['notes'].insert(0, {'id': 'rescued', 'title': 'From the rescue file', 'body': '', 'folder': 'Personal', 'pinned': False, 'created': 1, 'updated': 1})
    open('/tmp/daybook-rescue-in.json', 'w').write(json.dumps({'app': 'Daybook', 'format': 2, 'state': alt}))
    pg.set_input_files('#ssFile', '/tmp/daybook-rescue-in.json'); pg.wait_for_timeout(1200)
    pg.goto(BLANK); pg.evaluate("localStorage.removeItem('daybook-test-crash')"); pg.goto(URL); settle(pg)
    ok(state(pg)['notes'][0]['title'] == 'From the rescue file', 'safe start: restoring a backup file works without the app running')
    c.close()
    # ================= 9. forward compatibility: records from a newer version are never touched =================
    # (1.2.1 introduced this for layouts/countdowns; 1.3 knows those types, so goals and an invented type stand in for "newer")
    c = ctx(); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    plant(pg, {'daybook-pwa-v1': json.dumps(O)}, O); pg.goto(URL); settle(pg)
    FOREIGN = [
        {'id': 'goal:G1', 'type': 'goal', 'order': 0, 'parentId': None, 'deletedAt': None, 'links': ['task:x'], 'savedAt': 1, 'data': {'id': 'G1', 'title': 'Run a 10k', 'target': 10}},
        {'id': 'zzz:1', 'type': 'zzz', 'order': 3, 'parentId': 'folder:does-not-exist', 'deletedAt': None, 'links': [], 'savedAt': 1, 'data': {'id': '1', 'anything': [1, 2]}}]
    KNOWN = [
        {'id': 'layout:L1', 'type': 'layout', 'order': 9, 'parentId': None, 'deletedAt': None, 'links': [], 'savedAt': 1, 'data': {'id': 'L1', 'name': 'My layout', 'widgets': [{'id': 'w1', 'kind': 'water', 'size': 'S', 'settings': {}}, {'id': 'w2', 'kind': 'goals', 'size': 'M', 'settings': {'g': 'G1'}}]}},
        {'id': 'countdown:C1', 'type': 'countdown', 'order': 0, 'parentId': None, 'deletedAt': None, 'links': [], 'savedAt': 1, 'data': {'id': 'C1', 'title': 'Trip', 'date': '2027-06-01'}}]
    pg.evaluate("""f=>new Promise(r=>{const q=indexedDB.open('daybook3');q.onsuccess=()=>{const tx=q.result.transaction('records','readwrite');f.forEach(x=>tx.objectStore('records').put(x));tx.oncomplete=()=>{q.result.close();r()}}})""", FOREIGN + KNOWN)
    pg.evaluate("localStorage.removeItem('daybook-pwa-v1')"); pg.reload(); settle(pg)
    pg.evaluate("state.settings.dashboard={activeLayoutId:'L1'};state.settings.future={x:1};persist()"); flush(pg)
    def foreign_ok():
        recs = {r['id']: r for r in pg.evaluate(V3, 'records')}
        return all(recs.get(f['id']) == f for f in FOREIGN)
    def l1_ok():
        L = [l for l in state(pg).get('layouts', []) if l['id'] == 'L1']
        return bool(L) and [w['kind'] for w in L[0]['widgets']] == ['water', 'goals']
    M = meta(pg)
    ok(foreign_ok() and pg.evaluate('store.foreign') == 2, 'loads data containing 2 records of unknown types without changing them')
    ok(l1_ok() and state(pg)['countdowns'][0]['title'] == 'Trip' and pg.locator('#screen').count() == 1, '1.3 reads layout and countdown records; a widget kind from a newer version is kept, not dropped')
    ok('goals' not in (M.get('top') or {}) and 'layouts' not in (M.get('top') or {}), 'reserved keys never land in meta')
    pg.click('.tab[data-tab=tasks]'); pg.click('[data-act=task-new]'); pg.wait_for_timeout(450); pg.fill('#tTitle', 'Edit under 1.3'); pg.click('[data-act=task-save]'); pg.wait_for_timeout(400)
    pg.click('.tab[data-tab=notes]'); pg.locator('.nrow', has_text='Ideas').click(); pg.wait_for_timeout(500); pg.click('[data-act=note-delete]'); pg.wait_for_timeout(900)
    pg.click('.tab[data-tab=home]'); pg.wait_for_timeout(300); flush(pg)
    ok(foreign_ok() and l1_ok(), 'unknown records unchanged after adding a task and deleting a note')
    pg.reload(); settle(pg)
    ok(state(pg)['settings'].get('future') == {'x': 1} and meta(pg)['settings'].get('future') == {'x': 1}, 'a newer version\'s setting survives edits and reopening')
    pg.click('[data-act=settings]'); pg.wait_for_timeout(450); pg.click('[data-act=backups]'); pg.wait_for_timeout(900)
    btn = pg.locator('[data-act=bk-restore][data-id="pre-v3"]'); btn.click(); btn.click(); pg.wait_for_timeout(900); flush(pg)
    ok(foreign_ok(), 'unknown records unchanged after restoring a backup')
    ok(l1_ok() and state(pg)['countdowns'][0]['title'] == 'Trip', 'restoring a backup made before 1.3 keeps the current layouts and countdowns')
    path = '/tmp/daybook-fc-import.json'; open(path, 'w').write(json.dumps({'app': 'Daybook', 'format': 2, 'state': O}))
    pg.click('[data-act=settings]'); pg.wait_for_timeout(450); pg.set_input_files('#importFile', path); pg.wait_for_timeout(1200); flush(pg)
    pg.reload(); settle(pg); repairs = json.dumps(meta(pg).get('repairs') or [])
    ok(foreign_ok() and 'zzz:1' not in repairs and l1_ok(), 'after importing an old file and reopening: unknown records unchanged, no false "repair", layouts kept')
    ok(not errs, 'no errors in this section %s' % errs[:2])
    c.close()
    # ================= 10. damaged layout data never stops the app from starting =================
    c = ctx(); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    bad = copy.deepcopy(O); bad['layouts'] = [{'id': 'L1', 'name': 'half a layout'}, None, {'id': 'L2', 'widgets': [None, {'id': 'a', 'kind': 'water', 'size': 'XL', 'settings': []}, {'kind': 'quote'}]}]
    bad['countdowns'] = [{'id': 'c', 'title': 5, 'date': 'soon'}, 7]; bad['settings']['dashboard'] = {'activeLayoutId': 'L2'}
    plant(pg, {'daybook-pwa-v1': json.dumps(bad)}, bad); pg.goto(URL); settle(pg)
    st = state(pg); L2 = [l for l in st['layouts'] if l['id'] == 'L2']
    ok(not errs and pg.locator('#ssExport').count() == 0 and len(st['tasks']) == len(O['tasks']), 'damaged layouts and countdowns: Daybook still starts normally with all data')
    ok([l['id'] for l in st['layouts']] == ['L1', 'L2'] and st['layouts'][0]['widgets'] == [] and L2 and L2[0]['widgets'] == [{'id': 'a', 'kind': 'water', 'size': 'S', 'settings': {}}],
       'broken entries are repaired or dropped, the good parts kept: %s' % json.dumps(st['layouts'])[:160])
    ok(st['countdowns'] == [{'id': 'c', 'title': '5', 'date': st['countdowns'][0]['date']}] and len(st['countdowns'][0]['date']) == 10, 'a broken countdown is repaired')
    c.close()
    b.close()
print('RESULT %d/%d passed' % (sum(R), len(R)))
sys.exit(0 if all(R) else 1)
