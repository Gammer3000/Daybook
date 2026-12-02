"""1.3 dashboard: widgets, settings, edit mode, Undo, layouts, persistence, shared data, phone sizes, motion, offline.
Run via tests/run_all.sh, or: DAYBOOK_URL=... DAYBOOK_PREV_URL=<deployed build URL> python3 tests/test_dashboard.py"""
import json, os, sys, copy
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops
URL = os.environ.get('DAYBOOK_URL', 'http://localhost:8765/'); BLANK = URL + 'tests/blank.html'
PREV = os.environ.get('DAYBOOK_PREV_URL', '')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome'); OUT = os.environ.get('DAYBOOK_OUT', '/tmp/daybook-test-out'); os.makedirs(OUT, exist_ok=True)
FX = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures')
R = []
def ok(c, m): R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + m, flush=True)
O = json.load(open(os.path.join(FX, 'real-1.1.2.json'), encoding='utf-8'))['indexedDB']
PLANT = """f=>new Promise(res=>{localStorage.clear();if(f.ls)localStorage.setItem('daybook-pwa-v1',f.ls);
  const wipe=n=>new Promise(r=>{const d=indexedDB.deleteDatabase(n);d.onsuccess=d.onerror=d.onblocked=()=>r()});
  Promise.all([wipe('daybook3'),wipe('daybook')]).then(()=>{if(!f.idb)return res();const q=indexedDB.open('daybook',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');
  q.onsuccess=()=>{const tx=q.result.transaction('kv','readwrite');tx.objectStore('kv').put(f.idb,'state');tx.oncomplete=()=>{q.result.close();res()}}})})"""
V3 = """name=>new Promise(r=>{const q=indexedDB.open('daybook3');q.onsuccess=()=>{const g=q.result.transaction(name).objectStore(name).getAll();g.onsuccess=()=>{q.result.close();r(g.result)}}})"""
def settle(pg): pg.wait_for_function("typeof store!=='undefined'&&store.mode!=='pending'", timeout=20000); pg.wait_for_timeout(300)
def J(pg, expr): return json.loads(pg.evaluate('JSON.stringify(' + expr + ')'))
def flush(pg): pg.evaluate('saveIDB()'); pg.wait_for_timeout(350)
def layout(pg): return J(pg, 'activeLayout()')
def kinds(pg): return [w['kind'] + w['size'] for w in layout(pg)['widgets'] if not w.get('hidden')]
def edit(pg): pg.click('[data-act=dash-edit]'); pg.wait_for_timeout(350)
def wtool(pg, kind, act, n=0):
    ids = [w['id'] for w in layout(pg)['widgets'] if w['kind'] == kind and not w.get('hidden')]
    pg.locator('.we[data-wid="%s"] [data-act=%s]' % (ids[n], act)).click(); pg.wait_for_timeout(300)
def overflow(pg):
    return pg.evaluate("""(()=>{const W=innerWidth;const bad=[];if(document.documentElement.scrollWidth>W)bad.push('page '+document.documentElement.scrollWidth);
      document.querySelectorAll('#screen [data-wid]').forEach(e=>{if(getComputedStyle(e).display==='contents')return;const r=e.getBoundingClientRect();if(r.right>W+0.5||r.left<-0.5)bad.push(e.getAttribute('data-wid')+' '+Math.round(r.left)+'..'+Math.round(r.right))});
      document.querySelectorAll('#screen .card').forEach(e=>{const r=e.getBoundingClientRect();if(r.right>W+0.5)bad.push('card '+Math.round(r.right))});return bad})()""")

# static: script files share one global scope, so a function name used twice silently replaces the earlier one
import re
_seen = {}
for _f in ['core', 'data', 'store', 'logic', 'render', 'look', 'drop', 'sheets', 'reminders', 'dash', 'events', 'boot']:
    for _n in re.findall(r'(?:^|[;}\n])\s*function\s+([A-Za-z_$][\w$]*)\s*\(', open(os.path.join(os.path.dirname(FX), '..', 'js', _f + '.js'), encoding='utf-8').read()):
        _seen.setdefault(_n, []).append(_f)
_dup = {k: v for k, v in _seen.items() if len(v) > 1}
ok(not _dup, 'no two scripts declare the same function name %s' % (_dup or ''))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME) if os.path.exists(CHROME) else p.chromium.launch()
    def ctx(**kw):
        a = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, accept_downloads=True, timezone_id='America/Denver'); a.update(kw)
        return b.new_context(**a)
    def fresh(c, data=O):
        pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BLANK); pg.evaluate(PLANT, {'ls': json.dumps(data) if data else None, 'idb': data}); pg.goto(URL); settle(pg); pg.errs = errs; return pg

    # ---------- 1. starting layout ----------
    c = ctx(); pg = fresh(c, None)
    L = J(pg, 'state.layouts')
    ok(len(L) == 1 and L[0]['name'] == 'Classic' and L[0]['base'] == 'classic' and J(pg, 'state.settings.dashboard.activeLayoutId') == L[0]['id'], 'new install starts on Classic')
    ok([w['kind'] + w['size'] for w in L[0]['widgets']] == ['greetingM', 'progressL', 'quoteM', 'waterM', 'taskprogressM', 'remindersM', 'tasksL', 'habitsL'], 'Classic = the 1.2 Home sections in the same order')
    flush(pg); recs = pg.evaluate(V3, 'records')
    ok(any(r['type'] == 'layout' for r in recs), 'layouts are saved as records in the shared store')
    c.close()
    c = ctx(); pg = fresh(c)
    ok(J(pg, 'activeLayout().name') == 'Classic' and pg.locator('.ring').count() == 1 and pg.locator('.water').count() == 1, 'existing user upgrading from 1.2 data lands on Classic')
    c.close()

    # ---------- 2. Classic is pixel-identical to the deployed build, full page ----------
    if PREV:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        HIDE = 'canvas.pxdrop{visibility:hidden!important}*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}'
        for theme, look in [('original', {}), ('midnight', {'mode': 'dark', 'accent': '#7c8cff', 'bg': 'cool', 'radius': 1.1}), ('minimal', {'accent': '#2b2b2e', 'bg': 'paper', 'card': 'outline', 'radius': .45, 'density': 'compact', 'font': 'minimal', 'heading': .95, 'weight': 'light', 'boldHead': False})]:
            shots = {}
            for name, url in [('prev', PREV), ('new', URL)]:
                c = ctx(reduced_motion='reduce'); pg = c.new_page(); pg.clock.install(time='2026-11-28T10:30:00-07:00'); pg.clock.pause_at('2026-11-28T10:30:00-07:00')
                d = copy.deepcopy(O); d['settings']['look'] = dict({'mode': 'light', 'accent': '#2f7bf5', 'bg': 'warm', 'bgCustom': '', 'card': 'soft', 'radius': 1, 'density': 'comfy', 'font': 'system', 'size': 'm', 'heading': 1, 'weight': 'regular', 'boldHead': True}, **look); d['settings']['motion'] = 'off'
                pg.goto(url + 'tests/blank.html'); pg.evaluate(PLANT, {'ls': json.dumps(d), 'idb': d}); pg.goto(url); pg.clock.run_for(2000); pg.reload(); pg.clock.run_for(2000)
                pg.add_style_tag(content=HIDE); pg.clock.run_for(200); f = os.path.join(OUT, 'classic-%s-%s.png' % (theme, name)); pg.screenshot(path=f, full_page=True); shots[name] = f
                if name == 'new': btn_top = pg.evaluate("document.querySelector('.dash-edit-btn').getBoundingClientRect().top+scrollY") * 2
                c.close()
            a = Image.open(shots['prev']).convert('RGB'); n = Image.open(shots['new']).convert('RGB')
            box = ImageChops.difference(a, n.crop((0, 0, a.width, a.height))).getbbox() if n.height >= a.height else 'shorter'
            if box not in (None, 'shorter') and box[1] >= btn_top - 4: box = None   # the only change is the new Edit Home button under the last line
            ok(box is None and n.height - a.height < 140, 'Classic Home, whole page, %s theme: identical to the deployed version (only "Edit Home" added below the last line)' % theme + ('' if box is None else ' diff %s' % (box,)))

    # ---------- 3. edit mode: entering, inert content, leaving ----------
    c = ctx(); pg = fresh(c)
    edit(pg); ok(pg.locator('.we').count() == 8 and pg.locator('.dedit-top').count() == 1, 'Edit Home button opens edit mode with every widget editable')
    hid = pg.evaluate("document.querySelector('.we .hrow')?document.querySelector('.we .hrow').getAttribute('data-hid'):null")
    done0 = pg.evaluate('doneReq()'); pg.locator('.we .wbody').last.click(position={'x': 60, 'y': 120}, force=True); pg.wait_for_timeout(200)
    ok(pg.evaluate('doneReq()') == done0, 'in edit mode, tapping inside a widget does not check habits or open things')
    pg.click('[data-act=dash-done]'); pg.wait_for_timeout(300); ok(pg.locator('.we').count() == 0, 'Done leaves edit mode')
    cdp = c.new_cdp_session(pg); pg.locator('.water').scroll_into_view_if_needed(); bx = pg.locator('.water').bounding_box(); wb = pg.evaluate('dayRec().w||0')
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': bx['x'] + 150, 'y': bx['y'] + 30}]}); pg.wait_for_timeout(800)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); pg.wait_for_timeout(400)
    ok(pg.locator('.we').count() > 0, 'long-pressing a widget enters edit mode (like the iPhone Home Screen)')
    ok(pg.evaluate('dayRec().w||0') == wb and pg.evaluate('ui.sheet') is None, 'the long-press did not also tap the widget (no water sheet, no water added)')
    pg.click('.tab[data-tab=tasks]'); pg.wait_for_timeout(300); pg.click('.tab[data-tab=home]'); pg.wait_for_timeout(300)
    ok(pg.locator('.we').count() == 0, 'switching tabs leaves edit mode; navigation unchanged')
    pg.click('[data-act=settings]'); pg.wait_for_timeout(450); pg.click('#sheet [data-act=dash-edit]'); pg.wait_for_timeout(500)
    ok(pg.locator('.we').count() > 0, 'Settings › Home screen also opens edit mode')
    c.close()

    # ---------- 4. every widget, every size, every setting ----------
    c = ctx(); pg = fresh(c); edit(pg)
    pg.click('[data-act=dw-add]'); pg.wait_for_timeout(450)
    for k in ['tasksum', 'countdown', 'comingup']:
        pg.click('[data-act=dw-addkind][data-k=%s]' % k); pg.wait_for_timeout(450)
        if k != 'comingup': pg.click('[data-act=dw-add]'); pg.wait_for_timeout(450)
    ok(set(['tasksumS', 'countdownS', 'comingupL']) <= set(kinds(pg)) or set(['tasksumS', 'countdownS']) <= set(kinds(pg)), 'Add widget adds new kinds: %s' % kinds(pg)[-3:])
    W = json.loads(pg.evaluate('JSON.stringify(WIDGETS)'))
    sizes_ok = []
    for k, d in W.items():
        ids = [w['id'] for w in layout(pg)['widgets'] if w['kind'] == k and not w.get('hidden')]
        if not ids: continue
        for _ in range(len(d['sizes'])):
            sz = [w['size'] for w in layout(pg)['widgets'] if w['id'] == ids[0]][0]
            html = pg.evaluate("id=>document.querySelector('[data-wid=\"'+id+'\"] .wbody').innerHTML.length", ids[0])
            sizes_ok.append((k, sz, html > 40 and not overflow(pg)))
            if len(d['sizes']) > 1: pg.locator('.we[data-wid="%s"] [data-act=dw-size]' % ids[0]).click(); pg.wait_for_timeout(250)
    ok(all(x[2] for x in sizes_ok) and len(sizes_ok) == sum(len(d['sizes']) for d in W.values()), 'all %d widget kinds render at all %d sizes without overflow' % (len(W), len(sizes_ok)) + ('' if all(x[2] for x in sizes_ok) else ' %s' % [x for x in sizes_ok if not x[2]]))
    pg.click('[data-act=dash-done]'); pg.wait_for_timeout(300)
    def setw(kind, key, val):
        pg.evaluate("a=>{const w=activeLayout().widgets.find(w=>w.kind===a[0]&&!w.hidden);w.settings[a[1]]=a[2];persist();renderAll()}", [kind, key, val]); pg.wait_for_timeout(150)
    def sizew(kind, s): pg.evaluate("a=>{const w=activeLayout().widgets.find(w=>w.kind===a[0]&&!w.hidden);w.size=a[1];persist();renderAll()}", [kind, s]); pg.wait_for_timeout(150)
    setw('greeting', 'clock', True); ok(pg.locator('[data-clock]').count() == 1, 'greeting: clock setting shows a live clock')
    t1 = pg.inner_text('[data-clock]'); setw('greeting', 'seconds', True); pg.wait_for_timeout(1300); t2 = pg.inner_text('[data-clock]')
    ok(t1 != t2 and t2.count(':') == 2, 'clock ticks (with seconds: %s -> %s)' % (t1, t2))
    sizew('greeting', 'L'); ok(pg.locator('.clockbig').count() == 1, 'greeting L shows the big clock')
    setw('progress', 'msg', False); setw('progress', 'week', False); ok(pg.locator('.msg').count() == 0 and pg.locator('.week').count() == 0, 'progress: message and week strip can be hidden')
    sizew('progress', 'S'); ok(pg.locator('.ring.sm').count() == 1, 'progress S is the small ring')
    setw('habits', 'current', True); ok(pg.locator('.routine').count() == 1, 'habits: "only the current routine" shows one routine')
    sizew('habits', 'M'); ok(pg.locator('.hsm-row').count() == 3, 'habits M shows 3 compact routine bars')
    pg.evaluate("""()=>{const k=today();for(let i=0;i<7;i++)state.tasks.push({id:'tt'+i,title:'Test task '+i,priority:'medium',due:i<2?k:'',time:'',remind:false,category:'School',done:false,doneAt:0});persist();renderAll()}""")
    setw('tasks', 'count', 5); ok(pg.locator('.trow').count() == 5, 'tasks: count setting (5)')
    setw('tasks', 'scope', 'today'); n_today = pg.evaluate("state.tasks.filter(t=>!t.done&&t.due&&t.due<=today()).length")
    ok(pg.locator('.trow').count() == min(5, n_today), 'tasks: "due today + overdue" shows only those (%d)' % n_today)
    setw('water', 'dots', False); ok(pg.locator('.glasses').count() == 0, 'water: glass dots can be hidden')
    sizew('water', 'S'); ok(pg.locator('.water-s canvas.pxdrop').count() == 1, 'water S keeps the animated pixel drop')
    pg.evaluate("()=>{const d=new Date();d.setDate(d.getDate()+10);state.tasks.push({id:'far',title:'Ten days out',priority:'low',due:ymd(d),time:'',remind:false,category:'School',done:false,doneAt:0});persist();renderAll()}")
    setw('comingup', 'days', 7); a7 = 'Ten days out' in pg.inner_text('#screen'); setw('comingup', 'days', 14); a14 = 'Ten days out' in pg.inner_text('#screen')
    ok(not a7 and a14, 'coming up: look-ahead setting (a task 10 days out shows at 14 days, not 7)')
    pg.evaluate("()=>{const w=activeLayout().widgets.find(w=>w.kind==='quote');w.color='green';persist();renderAll()}")
    ok('--p-green' in (pg.get_attribute('[data-wid]:has(.quote)', 'style') or ''), 'custom widget color applies through the theme palette')
    ok(not pg.errs, 'no JavaScript errors so far %s' % pg.errs[:2])
    c.close()

    # ---------- 5. countdowns ----------
    c = ctx(timezone_id='America/Denver'); pg = c.new_page(); pg.clock.install(time='2027-03-13T12:00:00-07:00'); pg.goto(BLANK); pg.evaluate(PLANT, {'ls': json.dumps(O), 'idb': O}); pg.goto(URL); settle(pg)
    edit(pg); pg.click('[data-act=dw-add]'); pg.wait_for_timeout(400); pg.click('[data-act=dw-addkind][data-k=countdown]'); pg.wait_for_timeout(400)
    wtool(pg, 'countdown', 'dw-settings'); pg.click('[data-act=cd-new]'); pg.wait_for_timeout(400)
    ok(pg.locator('[data-act=cd-save]').is_disabled(), 'new countdown: Add disabled until it has a title')
    pg.fill('#cdTitle', 'Spring break'); pg.fill('#cdDate', '2027-03-15'); pg.click('[data-act=cd-color][data-c=teal]'); pg.click('[data-act=cd-save]'); pg.wait_for_timeout(400)
    pg.click('[data-act=dash-done]'); pg.wait_for_timeout(300); txt = pg.inner_text('#screen')
    ok('Spring break' in txt and '2' in pg.inner_text('.cd .wbig'), 'countdown shows 2 days across the daylight-saving change (Mar 13 -> 15, Denver)')
    pg.clock.set_fixed_time('2027-03-15T00:00:30-06:00'); pg.reload(); settle(pg)
    ok(pg.inner_text('.cd .wbig') == 'Today', 'on the day it shows Today')
    cds = J(pg, 'state.countdowns'); lw = [w for w in layout(pg)['widgets'] if w['kind'] == 'countdown'][0]
    ok(len(cds) == 1 and lw['settings']['cd'] == cds[0]['id'] and 'title' not in lw['settings'], 'the widget points at the countdown by id (no copy)')
    pg.click('.cd'); pg.wait_for_timeout(400); pg.click('[data-act=cd-delete]'); pg.wait_for_timeout(400)
    ok(pg.locator('.cd-empty').count() == 1, 'deleting a countdown leaves the widget asking for another one (nothing else deleted)')
    pg.click('#toast [data-act=undo]'); pg.wait_for_timeout(300); ok(pg.locator('.cd').count() == 1, 'Undo brings the countdown back')
    c.close()

    # ---------- 6. hide, show, move, drag, Undo ----------
    c = ctx(); pg = fresh(c); edit(pg); start = layout(pg)
    wtool(pg, 'quote', 'dw-hide'); ok('quoteM' not in kinds(pg) and pg.locator('#toast [data-act=undo]').count() == 1, 'hide removes the widget and offers Undo')
    pg.click('[data-act=dw-add]'); pg.wait_for_timeout(400); pg.click('[data-act=dw-show]'); pg.wait_for_timeout(400)
    ok('quoteM' in kinds(pg) and [w for w in layout(pg)['widgets'] if w['kind'] == 'quote'][0]['id'] == [w for w in start['widgets'] if w['kind'] == 'quote'][0]['id'], 'a hidden widget comes back from Add widget with its settings')
    wtool(pg, 'water', 'dw-settings'); pos0 = kinds(pg).index('waterM'); pg.click('[data-act=ws-up]'); pg.wait_for_timeout(300)
    ok(kinds(pg).index('waterM') == pos0 - 1, 'Move up in widget settings (accessible)'); pg.click('[data-act=ws-down]'); pg.wait_for_timeout(300)
    ok(kinds(pg).index('waterM') == pos0, 'Move down in widget settings'); pg.locator('.sheet-head [data-act=close-sheet]').click(); pg.wait_for_timeout(400)
    ids = [w['id'] for w in layout(pg)['widgets']]; pg.locator('.we[data-wid="%s"] [data-wgrip]' % ids[3]).focus(); pg.keyboard.press('ArrowUp'); pg.wait_for_timeout(300)
    ok([w['id'] for w in layout(pg)['widgets']][2] == ids[3], 'arrow keys on the drag handle move a widget (keyboard/VoiceOver)')
    before = [w['id'] for w in layout(pg)['widgets']]
    cdp = c.new_cdp_session(pg); gr = pg.locator('.we[data-wid="%s"] [data-wgrip]' % before[1]); gr.scroll_into_view_if_needed(); g = gr.bounding_box()
    tgt = pg.locator('.we[data-wid="%s"]' % before[4]).bounding_box(); x, y = g['x'] + g['width'] / 2, g['y'] + g['height'] / 2
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
    for i in range(1, 16): cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y + (tgt['y'] + tgt['height'] * .75 - y) * i / 15}]}); pg.wait_for_timeout(30)
    pg.wait_for_timeout(200); cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); pg.wait_for_timeout(600)
    after = [w['id'] for w in layout(pg)['widgets']]
    ok(after != before and after.index(before[1]) > 1 and sorted(after) == sorted(before), 'touch-dragging the handle reorders widgets (%d -> %d)' % (1, after.index(before[1])))
    y0 = pg.evaluate('scrollY'); bb = pg.locator('.we').nth(2).bounding_box()
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 200, 'y': 700}]})
    for i in range(1, 13): cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': 200, 'y': 700 - 35 * i}]})
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); pg.wait_for_timeout(500)
    ok(pg.evaluate('scrollY') > y0 + 100 and [w['id'] for w in layout(pg)['widgets']] == after, 'in edit mode a normal swipe still scrolls and does not move widgets')
    pg.evaluate('scrollTo(0,0)')
    snap0 = J(pg, 'state.layouts')
    wtool(pg, 'progress', 'dw-size'); wtool(pg, 'reminders', 'dw-hide'); wtool(pg, 'tasks', 'dw-settings'); pg.click('[data-act=ws-count][data-v="8"]'); pg.locator('.sheet-head [data-act=close-sheet]').click(); pg.wait_for_timeout(400)
    for i in range(3): pg.click('[data-act=dash-undo]'); pg.wait_for_timeout(250)
    ok(J(pg, 'state.layouts') == snap0, 'three changes, three Undos: layout exactly as before')
    flush(pg); pg.reload(); settle(pg)
    ok(J(pg, 'state.layouts') == snap0, 'the undone state is what gets saved (same after reopening)')
    c.close()

    # ---------- 7. layouts: create, switch, rename, reset, restore Classic, delete safely ----------
    c = ctx(); pg = fresh(c); edit(pg)
    sets = {}
    for bid in ['today', 'focus', 'wellness', 'planner']:
        pg.click('[data-act=dl-new]'); pg.wait_for_timeout(400); pg.click('[data-act=dl-create][data-from=%s]' % bid); pg.wait_for_timeout(450)
        sets[bid] = tuple(kinds(pg)); ok(not overflow(pg), '%s layout: no overflow' % bid)
    sets['classic'] = tuple(['greetingM', 'progressL', 'quoteM', 'waterM', 'taskprogressM', 'remindersM', 'tasksL', 'habitsL'])
    ok(len(set(sets.values())) == 5 and all(5 <= len(v) <= 8 for v in sets.values()), 'the 5 built-in layouts are all different (5 to 8 widgets each)')
    names = J(pg, 'state.layouts.map(l=>l.name)'); ok(names == ['Classic', 'Today', 'Focus day', 'Wellness', 'Planner'], 'layouts saved: %s' % names)
    pg.click('[data-act=dl-switch]:has-text("Today")'); pg.wait_for_timeout(300); ok(J(pg, 'activeLayout().name') == 'Today' and tuple(kinds(pg)) == sets['today'], 'switching layouts shows that layout')
    wtool(pg, 'water', 'dw-hide'); pg.click('[data-act=dl-switch]:has-text("Classic")'); pg.wait_for_timeout(300); pg.click('[data-act=dl-switch]:has-text("Today")'); pg.wait_for_timeout(300)
    ok('waterS' not in kinds(pg), 'edits stay with their own layout')
    pg.click('[data-act=dl-reset]'); pg.wait_for_timeout(300); ok(tuple(kinds(pg)) == sets['today'], 'Reset to its original layout')
    pg.click('[data-act=dl-menu]'); pg.wait_for_timeout(400); pg.fill('#lName', 'School days'); pg.dispatch_event('#lName', 'change'); pg.wait_for_timeout(300)
    ok(J(pg, 'activeLayout().name') == 'School days', 'rename a layout')
    pg.click('#dlDel'); pg.wait_for_timeout(200); ok(len(J(pg, 'state.layouts')) == 5, 'delete needs a second tap (first tap only asks)')
    pg.click('#dlDel'); pg.wait_for_timeout(400); ok(len(J(pg, 'state.layouts')) == 4, 'second tap deletes')
    pg.click('#toast [data-act=undo]'); pg.wait_for_timeout(300); ok(len(J(pg, 'state.layouts')) == 5 and 'School days' in J(pg, 'state.layouts.map(l=>l.name)'), 'Undo restores a deleted layout')
    pg.click('[data-act=dl-switch]:has-text("Classic")'); pg.wait_for_timeout(300); wtool(pg, 'quote', 'dw-hide'); wtool(pg, 'progress', 'dw-size')
    pg.click('[data-act=dl-classic]'); pg.wait_for_timeout(300); ok(tuple(kinds(pg)) == sets['classic'] and J(pg, 'activeLayout().name') == 'Classic', 'Restore the Classic layout resets an edited Classic')
    pg.evaluate("()=>{state.layouts=state.layouts.filter(l=>l.base!=='classic');ensureDashboard();persist();renderAll()}"); pg.wait_for_timeout(200)
    pg.click('[data-act=dl-classic]'); pg.wait_for_timeout(300); ok(J(pg, 'activeLayout().base') == 'classic' and tuple(kinds(pg)) == sets['classic'], 'Restore the Classic layout recreates it if it was deleted')
    while len(J(pg, 'state.layouts')) > 1:
        pg.click('[data-act=dl-menu]'); pg.wait_for_timeout(350); pg.click('#dlDel'); pg.click('#dlDel'); pg.wait_for_timeout(350)
    pg.click('[data-act=dl-menu]'); pg.wait_for_timeout(350)
    ok(pg.locator('#dlDel').count() == 0 and 'only layout' in pg.inner_text('#sheet'), 'the last layout can\'t be deleted')
    pg.locator('.sheet-head [data-act=close-sheet]').click(); pg.wait_for_timeout(300)
    c.close()

    # ---------- 8. persistence, no copies, shared data, export/restore ----------
    c = ctx(); pg = fresh(c); edit(pg)
    pg.click('[data-act=dl-new]'); pg.wait_for_timeout(400); pg.click('[data-act=dl-create][data-from=wellness]'); pg.wait_for_timeout(400)
    wtool(pg, 'countdown', 'dw-settings'); pg.click('[data-act=cd-new]'); pg.wait_for_timeout(400); pg.fill('#cdTitle', 'Concert'); pg.fill('#cdDate', '2027-01-20'); pg.click('[data-act=cd-save]'); pg.wait_for_timeout(400)
    wtool(pg, 'habits', 'dw-size'); pg.click('[data-act=dash-done]'); pg.wait_for_timeout(300); flush(pg)
    L1 = J(pg, 'state.layouts'); A1 = J(pg, 'state.settings.dashboard'); C1 = J(pg, 'state.countdowns')
    pg.close(); pg = c.new_page(); pg.goto(URL); settle(pg)
    ok(J(pg, 'state.layouts') == L1 and J(pg, 'state.settings.dashboard') == A1 and J(pg, 'state.countdowns') == C1 and J(pg, 'activeLayout().name') == 'Wellness', 'closing and reopening keeps layouts, the active layout and countdowns')
    recs = pg.evaluate(V3, 'records'); lrec = json.dumps([r for r in recs if r['type'] == 'layout'])
    titles = [t['title'] for t in O['tasks']] + [h['name'] for h in O['habits'] if len(h['name']) > 6]
    ok(not any(t in lrec for t in titles) and sum(1 for r in recs if r['type'] == 'countdown' and not r['deletedAt']) == 1, 'layout records hold no copies of tasks or habits; one countdown record')
    pg.click('[data-act=settings]'); pg.wait_for_timeout(400); pg.click('#sheet [data-act=dash-edit]'); pg.wait_for_timeout(400); pg.click('[data-act=dl-switch]:has-text("Classic")'); pg.click('[data-act=dash-done]'); pg.wait_for_timeout(300)
    hrow = pg.locator('.routine.open .hrow:not(.done)').first; hid = hrow.get_attribute('data-hid'); hrow.locator('[data-act=habit-toggle]').click(); pg.wait_for_timeout(300)
    pg.click('.tab[data-tab=habits]'); pg.wait_for_timeout(300)
    ok(pg.evaluate("h=>isDone(state.habits.find(x=>x.id===h))", hid) and pg.locator('#hlist .hrow.done[data-hid="%s"]' % hid).count() + pg.evaluate("h=>state.habits.find(x=>x.id===h).period!==ui.hPeriod?1:0", hid) >= 1, 'checking a habit in the widget is the same habit in the Habits tab')
    pg.click('.tab[data-tab=home]'); pg.wait_for_timeout(300); tr = pg.locator('.trow').first; tt = tr.inner_text().split('\n')[0]; tr.locator('[data-act=task-toggle]').click(); pg.wait_for_timeout(900)
    ok(pg.evaluate("t=>state.tasks.some(x=>x.done&&t.includes(x.title))", tt), 'completing a task in the widget completes the real task')
    w0 = pg.evaluate('dayRec().w||0'); pg.click('.water [data-act=water-add]'); pg.wait_for_timeout(300); pg.click('.drop-btn'); pg.wait_for_timeout(700)
    ok(pg.inner_text('.bigdrop b.num').startswith(str(w0 + 1)), 'water added from the widget shows in the water sheet')
    pg.locator('.sheet-head [data-act=close-sheet]').click(); pg.wait_for_timeout(300); flush(pg)
    pg.click('[data-act=settings]'); pg.wait_for_timeout(400)
    with pg.expect_download() as dl: pg.click('[data-act=export]')
    E = json.loads(open(dl.value.path(), encoding='utf-8').read())
    ok(len(E['state']['layouts']) == 2 and E['state']['countdowns'][0]['title'] == 'Concert', 'Export includes layouts and countdowns')
    c2 = ctx(); p2 = fresh(c2, None); path = os.path.join(OUT, 'dash-export.json'); open(path, 'w').write(json.dumps(E))
    p2.click('[data-act=settings]'); p2.wait_for_timeout(400); p2.set_input_files('#importFile', path); p2.wait_for_timeout(1000); flush(p2); p2.reload(); settle(p2)
    ok(J(p2, 'state.layouts') == E['state']['layouts'] and J(p2, 'state.countdowns') == E['state']['countdowns'], 'importing the file restores layouts and countdowns exactly')
    c2.close(); c.close()

    # ---------- 9. phone sizes x layouts x themes ----------
    bad = []
    for W in [320, 375, 390, 430]:
        c = ctx(viewport={'width': W, 'height': 800}); pg = fresh(c)
        for theme in [{}, {'mode': 'dark', 'bg': 'cool', 'accent': '#7c8cff'}, {'size': 'l', 'font': 'mono', 'density': 'spacious', 'heading': 1.3}]:
            pg.evaluate("t=>{Object.assign(state.settings.look,t);lookSig='';persist();renderAll()}", theme)
            for bid in ['classic', 'today', 'focus', 'wellness', 'planner']:
                pg.evaluate("b=>{let l=state.layouts.find(l=>l.base===b);if(!l){l=layoutFromBuiltin(b);state.layouts.push(l)}state.settings.dashboard.activeLayoutId=l.id;persist();renderAll()}", bid); pg.wait_for_timeout(60)
                o = overflow(pg)
                if o: bad.append('%d %s %s: %s' % (W, theme.get('mode', theme.get('font', 'light')), bid, o[:2]))
                if W == 320 and bid == 'focus': pg.click('[data-act=dash-edit]'); pg.wait_for_timeout(200); o = overflow(pg); pg.click('[data-act=dash-done]'); pg.wait_for_timeout(100); bad += ['edit 320 %s' % o] if o else []
        c.close()
    ok(not bad, 'no sideways overflow: 4 phone widths x 3 looks (light, dark, Large+Mono+Spacious) x 5 layouts, plus edit mode at 320' + (' | ' + '; '.join(bad[:4]) if bad else ''))

    # ---------- 10. motion and dark mode ----------
    c = ctx(); pg = fresh(c); pg.evaluate("state.settings.motion='full';persist();renderAll()"); edit(pg)
    MOVING = "[...document.querySelectorAll('.we')].some(e=>getComputedStyle(e).transform!=='none')"
    wtool(pg, 'water', 'dw-settings'); pg.click('[data-act=ws-up]'); pg.wait_for_timeout(60)
    full_anim = pg.evaluate(MOVING)
    pg.locator('.sheet-head [data-act=close-sheet]').click(); pg.wait_for_timeout(500)
    pg.evaluate("state.settings.motion='reduced';lookSig='';renderAll()"); wtool(pg, 'water', 'dw-settings'); pg.click('[data-act=ws-down]'); pg.wait_for_timeout(60)
    red_anim = pg.evaluate(MOVING)
    ok(full_anim and not red_anim, 'Full motion slides widgets into place; Reduced snaps without movement')
    pg.locator('.sheet-head [data-act=close-sheet]').click(); pg.wait_for_timeout(400)
    pg.evaluate("Object.assign(state.settings.look,{mode:'dark'});lookSig='';renderAll()"); pg.wait_for_timeout(200)
    dk = pg.evaluate("[...document.querySelectorAll('.we, .we .card')].every(e=>{const c=getComputedStyle(e).backgroundColor;const f=c.startsWith('color(')?c.match(/[\\d.]+/g).slice(0,3).map(x=>x*255):c.match(/\\d+/g).map(Number);return f[0]<90&&f[1]<90&&f[2]<90})")
    ok(dk, 'edit mode and every widget card follow dark mode')
    c.close()

    # ---------- 11. offline ----------
    c = ctx(); pg = fresh(c); pg.reload(); settle(pg); pg.wait_for_timeout(800)
    edit(pg); pg.click('[data-act=dl-new]'); pg.wait_for_timeout(400); pg.click('[data-act=dl-create][data-from=planner]'); pg.wait_for_timeout(400); pg.click('[data-act=dash-done]'); flush(pg)
    c.set_offline(True); pg.reload(); settle(pg)
    ok(J(pg, 'activeLayout().name') == 'Planner' and pg.locator('#screen .w').count() == 5 and pg.locator('header.top:not(.bare)').count() == 1 and pg.locator('.dash-edit-btn').count() == 1, 'offline: the dashboard opens on the saved layout')
    edit(pg); wtool(pg, 'reminders', 'dw-hide'); pg.click('[data-act=dash-done]'); flush(pg); pg.reload(); settle(pg)
    ok('remindersL' not in kinds(pg), 'offline: edits save and survive reopening')
    c.set_offline(False); ok(not pg.errs, 'no JavaScript errors %s' % pg.errs[:2]); c.close()
    b.close()
print('RESULT %d/%d passed' % (sum(R), len(R)))
sys.exit(0 if all(R) else 1)
