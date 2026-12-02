"""Pixel-compare every screen and sheet of two Daybook builds with the same saved data and a frozen clock.
Usage: python3 pixel_compare.py <baseline-url> <candidate-url> [fixture.json]
The animated water drop is hidden and animations are switched off so only layout, color and text are compared."""
import json, sys, os
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops
BASE, CAND = sys.argv[1], sys.argv[2]
FIX = sys.argv[3] if len(sys.argv) > 3 else os.path.join(os.path.dirname(__file__), 'fixtures', 'real-1.1.2.json')
fx = json.load(open(FIX))
HIDE = 'canvas.pxdrop{visibility:hidden!important}*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}'
INJECT = """f=>new Promise(r=>{localStorage.clear();for(const k in f.ls)if(f.ls[k]!=null)localStorage.setItem(k,f.ls[k]);
  indexedDB.deleteDatabase('daybook3');const q=indexedDB.open('daybook',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');
  q.onsuccess=()=>{const tx=q.result.transaction('kv','readwrite');tx.objectStore('kv').put(f.idb,'state');tx.oncomplete=()=>{q.result.close();r()}}})"""
def set_theme(pg, mode, theme):
    pg.evaluate("""a=>new Promise(r=>{const s=JSON.parse(localStorage.getItem('daybook-pwa-v1'));const T={original:{},midnight:{mode:'dark',accent:'#7c8cff',bg:'cool',radius:1.1},minimal:{accent:'#2b2b2e',bg:'paper',card:'outline',radius:.45,density:'compact',font:'minimal',heading:.95,weight:'light',boldHead:false}}[a];
      s.settings.look=Object.assign({mode:'light',accent:'#2f7bf5',bg:'warm',bgCustom:'',card:'soft',radius:1,density:'comfy',font:'system',size:'m',heading:1,weight:'regular',boldHead:true},T);s.settings.motion='off';s.savedAt=Date.now()+5e9;
      localStorage.setItem('daybook-pwa-v1',JSON.stringify(s));localStorage.removeItem('daybook-look');
      indexedDB.deleteDatabase('daybook3');const q=indexedDB.open('daybook',1);q.onsuccess=()=>{const tx=q.result.transaction('kv','readwrite');tx.objectStore('kv').put(s,'state');tx.oncomplete=()=>{q.result.close();r()}}})""", theme)
SHOTS = [('home', None), ('habits', None), ('tasks', None), ('notes', None),
         ('home', '[data-act=settings]'), ('home', '.drop-btn'), ('habits', '#hlist .hrow [data-act=habit-toggle]>>nth=-1|edit'),
         ('tasks', '[data-act=task-new]'), ('notes', '.nrow>>nth=0'), ('home', 'appearance'), ('home', 'reminders')]
def capture(url, outdir):
    os.makedirs(outdir, exist_ok=True); files = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for theme in ['original', 'midnight', 'minimal']:
            ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, timezone_id='America/Denver', reduced_motion='reduce')
            pg = ctx.new_page(); pg.clock.install(time='2026-11-28T10:30:00-07:00'); pg.clock.pause_at('2026-11-28T10:30:00-07:00')
            pg.goto(url); pg.wait_for_timeout(300)
            pg.evaluate(INJECT, {'ls': fx['localStorage'], 'idb': fx['indexedDB']}); set_theme(pg, None, theme)
            for i, (tab, action) in enumerate(SHOTS):
                pg.goto(url + '#' + tab); pg.reload(); pg.clock.run_for(1500); pg.wait_for_load_state('load'); pg.wait_for_timeout(300); pg.evaluate('scrollTo(0,0)'); pg.wait_for_timeout(100); pg.evaluate('scrollTo(0,0)'); pg.add_style_tag(content=HIDE)  # same scroll start for both builds (Chrome reload restoration varies)
                if action == 'appearance':
                    pg.click('[data-act=settings]'); pg.clock.run_for(600); pg.click('[data-act=appearance]'); pg.clock.run_for(900)
                elif action == 'reminders':
                    pg.click('[data-act=settings]'); pg.clock.run_for(600); pg.click('#sheet [data-act=reminders]'); pg.clock.run_for(900)
                elif action and action.endswith('|edit'):
                    pg.locator('#hlist .hrow [data-act=habit-edit]').last.click(); pg.clock.run_for(800)
                elif action:
                    pg.locator(action).first.click(); pg.clock.run_for(900)
                pg.evaluate("document.activeElement&&document.activeElement.blur&&document.activeElement.blur()")
                f = f'{outdir}/{theme}-{i:02d}-{tab}{"-"+action.split("]")[0].split("=")[-1].strip("[.") if action else ""}.png'.replace('>', '').replace(' ', '')
                pg.screenshot(path=f); files.append(os.path.basename(f))
            ctx.close()
        b.close()
    return files
fa = capture(BASE, '/tmp/pix/base'); fb = capture(CAND, '/tmp/pix/cand')
# Intended visual changes, each with its reason. Everything else must match the baseline pixel for pixel.
ALLOWED = {'minimal-04-home-settings.png': 'v1.2 adds the "Restore an automatic backup" row; 1.3 adds the "Home screen" row',
           'original-04-home-settings.png': 'v1.3 adds the "Home screen" row under Appearance',
           'midnight-04-home-settings.png': 'v1.3 adds the "Home screen" row under Appearance'}
bad = []
for f in fa:
    if f in ALLOWED: print('ALLOWED', f, '-', ALLOWED[f]); continue
    a = Image.open('/tmp/pix/base/' + f).convert('RGB'); c = Image.open('/tmp/pix/cand/' + f).convert('RGB')
    box = ImageChops.difference(a, c).getbbox()
    if box: bad.append((f, box))
for f, box in bad: print('DIFF', f, box)
print('PIXEL %d/%d screens identical or intended' % (len(fa) - len(bad), len(fa)))
sys.exit(1 if bad else 0)
