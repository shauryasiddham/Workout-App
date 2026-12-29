"""Drives the helper on an emulator: python3 android/emulator-test.py <helper.apk> <steady.apk> <health.apk> <shots dir>"""
import os, re, subprocess, sys, time
import xml.etree.ElementTree as ET
helper, steady, health, shots = sys.argv[1:5]
os.makedirs(shots, exist_ok=True)
APP, FAKE, HEALTH = 'app.steady.steps', 'org.chromium.webapk.fake_v2', 'com.example.health'
READ, WRITE = 'android.permission.health.READ_STEPS', 'android.permission.health.WRITE_STEPS'

def adb(*a, check=True):
    r = subprocess.run(['adb', *a], capture_output=True, text=True, timeout=120)
    if check and r.returncode: raise SystemExit(f'adb {a}: {r.stdout} {r.stderr}')
    return r.stdout
sh = lambda *a, **k: adb('shell', *a, **k)
def ok(c, m):
    if not c:
        shot('failed'); print(screen()); print(adb('logcat', '-d', '-t', '250')); raise SystemExit('FAIL: ' + m)
    print('ok -', m, flush=True)
def shot(n):
    with open(f'{shots}/{n}.png', 'wb') as f: f.write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
def nodes():
    for _ in range(5):
        sh('uiautomator', 'dump', '/sdcard/ui.xml', check=False)
        x = sh('cat', '/sdcard/ui.xml', check=False)
        if x.startswith('<?xml'): return list(ET.fromstring(x).iter('node'))
        time.sleep(1)
    return []
screen = lambda: ' | '.join(n.get('text') for n in nodes() if n.get('text'))
def find(t, wait=20):
    end = time.time() + wait
    while True:
        for n in nodes():
            if re.search(t, n.get('text') or ''): return n
        if time.time() > end: return None
        time.sleep(.5)
def tap(t):
    n = find(t); ok(n is not None, f'"{t}" is on screen')
    a, b, c, d = map(int, re.findall(r'\d+', n.get('bounds')))
    sh('input', 'tap', str((a + c) // 2), str((b + d) // 2)); time.sleep(1)
def seed(pkg, steps, ago=0, minute=5):
    adb('logcat', '-c')
    sh('am', 'start', '-W', '-n', f'{pkg}/app.steady.fake.Seed', '--el', 'steps', str(steps), '--ei', 'ago', str(ago), '--ei', 'minute', str(minute))
    said('seeded')
def said(want, wait=20):
    end = time.time() + wait
    while time.time() < end:
        for l in adb('logcat', '-d', '-s', 'STEADYFAKE:I').splitlines():
            if want in l: return l.split('STEADYFAKE:')[1].strip()
        time.sleep(.5)
    ok(False, f'log says "{want}"')
def opened(act=lambda: sh('am', 'start', '-n', f'{APP}/.MainActivity')):
    adb('logcat', '-c'); act(); return said('opened')

for apk in (helper, steady, health): adb('install', '-r', apk)
info = sh('dumpsys', 'package', APP)
asked = set(re.findall(r'(android\.permission\.[\w.]+)', info.split('requested permissions:')[1].split('install permissions:')[0]))
ok(asked == {READ}, f'asks for steps and nothing else: {asked}')
today, yesterday = sh('date', '+%Y-%m-%d').strip(), sh('date', '-d', '@' + str(int(sh('date', '+%s')) - 86400), '+%Y-%m-%d').strip()

# refused: explains itself, and Steady still opens
sh('am', 'start', '-n', f'{APP}/.MainActivity')
ok(find('Your steps, in Steady') is not None, 'first start explains itself'); shot('1-ask')
ok(opened(lambda: tap('Open Steady without steps')).endswith('/Workout-App/'), 'Steady opens without steps')

# allowed through Android's own page
sh('am', 'start', '-n', f'{APP}/.MainActivity'); tap('^Allow steps$')
time.sleep(4); shot('2-android-asks'); print('Android asks:', screen())
for _ in range(4):
    if READ + ': granted=true' in sh('dumpsys', 'package', APP): break
    for t in ('^Get started$', '^Allow all$', '^Steps$', '^Allow$', '^Done$'):
        n = find(t, 0)
        if n is not None and n.get('enabled') == 'true': tap(t); break
    time.sleep(1)
if READ + ': granted=true' not in sh('dumpsys', 'package', APP):
    for t in ('^Steps$', '^Allow$'): tap(t)
ok(READ + ': granted=true' in sh('dumpsys', 'package', APP), 'steps allowed on Android’s page')
ok(find('No steps yet') is not None, 'with no data it says what to do'); shot('3-empty')

# two apps share steps
for p in (FAKE, HEALTH): sh('pm', 'grant', p, WRITE)
seed(HEALTH, 5200); seed(HEALTH, 7100, ago=1); seed(FAKE, 900, minute=5); seed(FAKE, 300, minute=20)
sh('am', 'start', '-n', f'{APP}/.SetupActivity')
if find('Look again', 5) is not None: tap('Look again')
ok(find(r'Fake Health\n5,200|com.example.health\n5,200') is not None, 'lists one app with its steps')
ok(find(r'1,200 steps') is not None, 'and the other'); shot('4-sources'); print(screen())
tap('example.health|Fake Health')
u = opened(lambda: tap('^Open Steady$')); print(u)
ok(f'#steps={today}:5200,{yesterday}:7100&at=' in u, 'the chosen app’s numbers reach Steady, with yesterday')

# from the icon: straight through, up to date
seed(HEALTH, 800, minute=40)
ok(f'{today}:6000,' in opened(), 'opening again gives the new number')
ok(f'{today}:6000,' in opened(lambda: sh('am', 'start', '-a', 'android.intent.action.VIEW', '-c', 'android.intent.category.BROWSABLE', '-d', 'steady-steps://read')), 'Refresh works')
# taken away again: asks, never crashes
sh('pm', 'revoke', APP, READ); time.sleep(1)
sh('am', 'start', '-n', f'{APP}/.MainActivity')
ok(find('Your steps, in Steady') is not None, 'asks again if Android’s permission is taken away')
ok('FATAL EXCEPTION' not in '\n'.join(l for l in adb('logcat', '-d').splitlines() if 'app.steady' in l), 'no crashes')
print('HELPER TEST PASSED')
