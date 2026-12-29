"""Measures every sound that `scripts/sfx.py` wrote out, since nobody at the desk can listen: python3 scripts/sound-check.py <folder> [picture.png]

For each sound, the worst of its takes: how long it is, its highest point and its loudest 30 ms as played (dB under full), whether it hangs to one side of zero,
whether it begins and ends at nothing (or, for a loop, whether its end runs into its beginning), and where its energy lies. Then what must hold is checked, and
every broken rule is a line that begins with NO. The picture has all their spectra on one sheet, with lines at 150 Hz and 1.5 kHz.
"""
import json, os, sys, wave
import numpy as np

folder = sys.argv[1]; picture = sys.argv[2] if len(sys.argv) > 2 else os.path.join(folder, '..', 'spectra.png')
dB = lambda v: 20 * np.log10(max(v, 1e-12))
STEPS_AND_JAWS = ('Her steps',); JAWS = ('biteMiss', 'biteSoft', 'biteShell', 'grip', 'release')

def read(path):
    raw = open(path, 'rb').read(); sides = int.from_bytes(raw[22:24], 'little'); rate = int.from_bytes(raw[24:28], 'little')
    return rate, np.frombuffer(raw[44:], '<f4').reshape(-1, sides).astype(np.float64)

def window(x, rate):
    w = min(len(x), int(rate * 0.03)); c = np.concatenate([[0], np.cumsum(x ** 2)])
    return np.sqrt((c[w:] - c[:-w]).max() / w)

def bands(x, rate):
    X = np.abs(np.fft.rfft(x)) ** 2; f = np.fft.rfftfreq(len(x), 1 / rate); t = X.sum()
    share = lambda a, b: X[(f >= a) & (f < b)].sum() / t
    return share(0, 150), share(200, 600), share(1500, 1e9), (X * f).sum() / t, f, X

rows = {}; spectra = {}
for one in json.load(open(os.path.join(folder, 'list.json'))):
    rate, x = read(os.path.join(folder, one['file'])); mono = x.mean(axis=1) if x.shape[1] > 1 else x[:, 0]
    peak = np.abs(x).max(); loop = one.get('loop', False)
    low, mid, high, centre, f, X = bands(mono, rate)
    step = np.percentile(np.abs(np.diff(x[:, 0])), 99.9) + 1e-12
    # A loop's seam: the jump from its last sample to its first, against the biggest jumps there are inside it. Anything else: how far from nothing it begins and ends.
    ends = np.abs(x[0] - x[-1]).max() / step if loop else max(np.abs(x[0]).max(), np.abs(x[-1]).max()) / peak
    m = dict(ms=1000 * len(x) / rate, peak=dB(peak), loud=max(dB(window(x[:, c], rate)) for c in range(x.shape[1])), dc=abs(mono.mean()) / (np.sqrt((mono ** 2).mean()) + 1e-12), ends=ends, low=low, mid=mid, high=high, centre=centre, rms=dB(np.sqrt((x ** 2).mean())))
    r = rows.setdefault(one['id'], dict(one=one, takes=[])); r['takes'].append(m)
    grid = np.geomspace(60, 20000, 160); power = np.interp(grid, f, np.convolve(X, np.ones(9) / 9, 'same') if len(X) > 50 else X)
    spectra.setdefault(one['id'], []).append((grid, power))

bad = []
print(f"{'sound':13s} {'takes':>5s} {'ms':>6s} {'peak':>6s} {'loud':>6s} {'asked':>5s} {'<150Hz':>7s} {'200-600':>7s} {'>1.5k':>6s} {'centre':>7s} {'dc':>6s} {'ends':>6s}")
for id, r in rows.items():
    t = r['takes']; one = r['one']; worst = lambda k, f=max: f(m[k] for m in t)
    print(f"{id:13s} {len(t):5d} {worst('ms'):6.0f} {worst('peak'):6.1f} {worst('loud'):6.1f} {one['loud']:5d} {100 * worst('low'):6.1f}% {100 * worst('mid', min):6.1f}% {100 * worst('high', min):5.1f}% {worst('centre', min):7.0f} {worst('dc'):6.3f} {worst('ends'):6.3f}")
    no = lambda why: bad.append(f'NO {id}: {why}')
    if worst('peak') > -1: no(f"its highest point is {worst('peak'):.1f} dB, over -1")
    if abs(worst('loud') - one['loud']) > 1 or abs(worst('loud', min) - one['loud']) > 1: no(f"asked for {one['loud']} dB, is {worst('loud', min):.1f} to {worst('loud'):.1f}")
    if worst('dc') > 0.02: no(f"hangs to one side of zero ({worst('dc'):.3f})")
    if one.get('loop'):
        if worst('ends') > 1.5: no(f"a seam: the jump at its end is {worst('ends'):.1f} times the biggest inside it")
    elif worst('ends') > 0.01: no(f"begins or ends at {worst('ends'):.3f} of its highest point")
    if one['group'] in STEPS_AND_JAWS or id in JAWS:
        if worst('high', min) < 0.5: no(f"only {100 * worst('high', min):.0f}% of it is above 1.5 kHz")
        if worst('low') > 0.005: no(f"{100 * worst('low'):.1f}% of it is below 150 Hz")
    if id == 'nestTone' and worst('mid', min) < 0.2: no(f"only {100 * worst('mid', min):.0f}% between 200 and 600 Hz: a phone would not play it")
L = lambda id: rows[id]['takes'][0]['loud']
steps = max(L(i) for i in rows if rows[i]['one']['group'] == 'Her steps'); bite = min(L('biteMiss'), L('biteSoft'), L('biteShell'))
if steps > bite - 5: bad.append(f'NO steps ({steps:.1f}) are not far below a bite ({bite:.1f})')
if max(L('biteSoft'), L('biteShell')) > L('hurt') - 3: bad.append('NO a bite is not below being hurt')
BEDS = -28.5
loudest = max(rows, key=L)
if L(loudest) > BEDS + 9: bad.append(f'NO {loudest} is {L(loudest) - BEDS:.1f} dB over the beds')
if os.path.exists(os.path.join(folder, 'echo.wav')):
  rate, e = read(os.path.join(folder, 'echo.wav')); tail = np.cumsum((e[::-1, 0]) ** 2)[::-1]; tail = 10 * np.log10(tail / tail[0] + 1e-12)
  print(f"echo: {1000 * len(e) / rate:.0f} ms, down 30 dB after {1000 * np.argmax(tail < -30) / rate:.0f} ms, 60 dB after {1000 * np.argmax(tail < -60) / rate:.0f} ms; energy {np.sum(e[:, 0] ** 2):.2f}; above 3 kHz {100 * bands(e[:, 0], rate)[5][bands(e[:, 0], rate)[4] > 3000].sum() / (np.abs(np.fft.rfft(e[:, 0])) ** 2).sum():.1f}%")
print(f'the beds are at about {BEDS} dB; the loudest of these is {loudest} at {L(loudest):.1f}')
print('\n'.join(bad) if bad else 'Everything holds.')

import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
ids = list(rows); cols = 7; fig, axes = plt.subplots((len(ids) + cols - 1) // cols, cols, figsize=(21, 3 * ((len(ids) + cols - 1) // cols)))
for ax in axes.flat: ax.axis('off')
for ax, id in zip(axes.flat, ids):
    ax.axis('on')
    for grid, power in spectra[id]: ax.semilogx(grid, 10 * np.log10(power / power.max() + 1e-9), lw=0.8)
    ax.axvline(150, color='r', lw=0.6); ax.axvline(1500, color='g', lw=0.6); ax.set_ylim(-60, 3); ax.set_xlim(60, 20000)
    ax.set_title(f"{id}  {rows[id]['one']['loud']} dB  {max(m['ms'] for m in rows[id]['takes']):.0f} ms", fontsize=9); ax.tick_params(labelsize=6)
fig.suptitle('Every sound of an ant: where its energy lies (each take a line; red 150 Hz, green 1.5 kHz; dB under its own strongest)', fontsize=12)
fig.tight_layout(rect=(0, 0, 1, 0.975)); fig.savefig(picture, dpi=70); print('picture:', os.path.abspath(picture))
