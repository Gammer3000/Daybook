"""Builds the synthetic migration fixtures (deterministic, seeded) from the real 1.1.2 capture.
Writes tests/fixtures/large.json, unusual.json and oldest-shape.json in the same format as the real-*.json captures:
  {"version", "note", "localStorage": {"daybook-pwa-v1": <string or null>, ...}, "indexedDB": <state object or null>}
Run: python3 tests/make_fixtures.py"""
import json, os, random, datetime, copy
HERE = os.path.dirname(os.path.abspath(__file__)); FX = os.path.join(HERE, 'fixtures')
base = json.loads(json.load(open(os.path.join(FX, 'real-1.1.2.json')))['localStorage']['daybook-pwa-v1'])
R = random.Random(20261202)
def day(n): return (datetime.date(2026, 11, 28) - datetime.timedelta(days=n)).isoformat()
def write(name, note, ls_state, idb_state, ls_raw=None):
    json.dump({'version': 'synthetic', 'note': note,
               'localStorage': {'daybook-pwa-v1': ls_raw if ls_raw is not None else (json.dumps(ls_state, ensure_ascii=False) if ls_state is not None else None)},
               'indexedDB': idb_state}, open(os.path.join(FX, name), 'w'), ensure_ascii=False)

# ---- large: 3+ years of history, thousands of items (about 3 MB, still fits localStorage like a real heavy user) ----
L = copy.deepcopy(base)
hids = [h['id'] for h in L['habits']] + ['retiredHabit1', 'retiredHabit2']   # history for habits deleted long ago
L['log'] = {}
for n in range(1200):
    done = {h: R.randint(360, 1380) for h in hids if R.random() < 0.6}
    L['log'][day(n)] = {'h': done, 'n': len(done), 't': 21, 'w': R.randint(0, 12)}
L['tasks'] = [{'id': 't%05d' % i, 'title': 'Task %d %s' % (i, R.choice(['essay', 'groceries', 'call', 'review', 'pay bill'])),
               'priority': R.choice(['low', 'medium', 'high']), 'due': day(R.randint(-30, 900)) if R.random() < .7 else '',
               'time': R.choice(['', '09:00', '18:30']), 'remind': R.random() < .2, 'category': R.choice(['School', 'Personal', 'Home', 'Work', 'Errands ✨']),
               'done': R.random() < .6, 'doneAt': 0} for i in range(2500)]
L['folders'] = ['Personal', 'School', 'Ideas', 'Trips "2027"'] + ['Folder %d' % i for i in range(36)]
L['notes'] = [{'id': 'n%05d' % i, 'title': 'Note %d' % i, 'body': ('Line %d — ' % i) + ' '.join(R.choice(['alpha', 'beta', 'ñandú', '😀', 'שלום', 'gamma']) for _ in range(R.randint(20, 220))),
               'folder': R.choice(L['folders']), 'pinned': R.random() < .05, 'created': 1700000000000 + i * 1000, 'updated': 1700000000000 + i * 2000} for i in range(1500)]
L['reminders'] += [{'id': 'r%03d' % i, 'title': 'Reminder %d' % i, 'body': '', 'time': '%02d:%02d' % (R.randint(6, 22), R.randint(0, 59)), 'enabled': R.random() < .5, 'kind': 'custom'} for i in range(40)]
L['savedAt'] = 1796000000000
write('large.json', '1,200 days of history (incl. 2 deleted habits), 2,500 tasks, 1,500 notes, 40 folders, 45 reminders', L, L)

# ---- unusual: odd shapes that real data can drift into; every one must survive migration unchanged ----
U = copy.deepcopy(base)
U['futureField'] = {'kept': [1, 'two', None]}                      # unknown top-level key
U['settings']['someNewSetting'] = 'keep me'                          # unknown settings key
U['habits'].append({'id': 12345, 'name': 'Numeric id habit', 'period': 'night', 'icon': 'nope', 'color': 'mauve', 'time': '', 'remind': False, 'optional': False})
U['habits'].append({'id': 'nameless', 'period': 'morning'})          # missing name
U['tasks'] += [
    {'id': 'dup', 'title': 'Duplicate id A', 'priority': 'low', 'due': '', 'done': False},
    {'id': 'dup', 'title': 'Duplicate id B', 'priority': 'high', 'due': '', 'done': True, 'doneAt': 5},
    {'id': 'nocat', 'title': 'No category key', 'priority': 'medium', 'due': '2026-12-25', 'done': False},
    {'id': 'emptycat', 'title': 'Empty category', 'priority': 'medium', 'due': '', 'done': False, 'category': ''},
    {'id': 'nullcat', 'title': 'Null category', 'priority': 'medium', 'due': '', 'done': False, 'category': None},
    {'id': 'extra', 'title': '<script>alert(1)</script> & "quotes" ​ zero-width', 'priority': 'weird', 'due': 'not-a-date', 'done': False,
     'category': 'Ünïcödé / slash', 'custom': {'nested': [1, {'deep': True}]}},
    {'id': 'long', 'title': 'L' * 5000, 'priority': 'low', 'due': '', 'done': False, 'category': 'School'}]
U['notes'] += [
    {'id': 'ghost', 'title': 'Note in a folder that is not in the list', 'body': 'x', 'folder': 'Ghost folder', 'pinned': False, 'created': 1, 'updated': 2},
    {'id': 'nofolder', 'title': 'Note with no folder key', 'body': '', 'pinned': True, 'created': 3, 'updated': 4},
    {'id': 'nullfolder', 'title': 'Null folder', 'body': 'b', 'folder': None, 'pinned': False, 'created': 5, 'updated': 6},
    {'id': 'empty', 'title': '', 'body': '', 'folder': 'Personal', 'pinned': False, 'created': 7, 'updated': 8},
    {'id': 'rtl', 'title': 'مرحبا بالعالم', 'body': '🙂\n\n\ttabs and\r\nCRLF', 'folder': 'Trips "2027"', 'pinned': False, 'created': 9, 'updated': 10}]
U['folders'] = U['folders'] + ['Personal', '']                         # duplicate folder name + empty name
U['log']['2019-01-01'] = {'h': {'retired': 400}, 'n': 1, 't': 20, 'w': 3, 'note': 'extra field on a day'}   # very old day
U['log']['2020-02-29'] = {'n': 0, 't': 0, 'w': 0}                    # day with no habit map
U['log']['odd-key'] = {'h': {}, 'n': 0, 't': 0, 'w': 1}
U['reminders'].append({'id': 'rx', 'title': 'Reminder with extras', 'time': '07:45', 'enabled': True, 'kind': 'habit', 'period': 'morning', 'extra': [1, 2]})
U['savedAt'] = 1796000000000
write('unusual.json', 'Unknown fields, numeric and duplicate ids, missing/empty/null categories and folders, hidden folder, duplicate folder names, very old days, 5,000-char title, HTML, RTL, emoji', U, U)

# ---- oldest shape: before folders/reminders/water/push settings existed (pre-1.0 drafts); only localStorage ----
O = copy.deepcopy(base)
for k in ['folders', 'reminders']: O.pop(k, None)
for k in ['water', 'push', 'streakGoal', 'look', 'themes', 'motion', 'themeId', 'icon']: O['settings'].pop(k, None)
for h in O['habits']: h.pop('remind', None); h.pop('time', None)
for t in O['tasks']: t.pop('time', None); t.pop('remind', None)
O['savedAt'] = 1795000000000
write('oldest-shape.json', 'Oldest known shape: no folders/reminders keys, no water/push settings, no habit time/remind; localStorage only', O, None)
print('fixtures written:', sorted(f for f in os.listdir(FX)))
for f in ['large.json', 'unusual.json', 'oldest-shape.json']: print(f, os.path.getsize(os.path.join(FX, f)) // 1024, 'KB')
