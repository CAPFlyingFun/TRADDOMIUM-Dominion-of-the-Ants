"""Makes the sounds in public/audio/sfx out of the takes ElevenLabs made (sounds/raw, from scripts/sounds.json): python3 scripts/sfx.py [folder for the check]

What ElevenLabs gives is as long as was asked for, as loud as it happened to come out, with silence round it and now and then a rumble under it. Here each take
is looked at by numbers, since nobody at the desk can listen, and then:

  THROWN OUT when it is clearly off: clipped flat, next to nothing in it, or nearly all of it so low that a phone's speaker would not play it. Why is said.
  CUT. The silence at both ends goes. A patter of steps two seconds long becomes single patters, the five most alike in loudness. A loop becomes its steadiest
  stretch, whose end is laid over its beginning so that it comes round without a seam (as `ambience.py` does for the beds).
  CLEANED of what is under the pitch its row says: an ant's foot has no bass, and a speaker only rattles with it.
  MADE AS LOUD AS ITS ROW in src/game/data/sfx.json asks (`loud`: the loudest 30 ms, dB under full), never with its highest point over `peak`.
  WRITTEN as one MP3 a take, mono, 44.1 kHz, into public/audio/sfx/<id>-<n>.mp3, n from 1. How many takes there are of each, and how long a loop is, is written
  into sfx.json.

Then every file is read back as the game will hear it and laid as a WAV into the folder for the check, where `scripts/sound-check.py` measures it.
The originals stay in sounds/raw and are never shipped.
"""
import json, os, re, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt

RATE, IN, MORE = 44100, 0.2, 0.5
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAW, OUT, TABLE = os.path.join(HERE, 'sounds', 'raw'), os.path.join(HERE, 'public', 'audio', 'sfx'), os.path.join(HERE, 'src', 'game', 'data', 'sfx.json')
CHECK = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '.scratch', 'sfx')
dB = lambda v: 20 * np.log10(max(float(v), 1e-12))
camel = lambda id: re.sub(r'-([a-z])', lambda m: m.group(1).upper(), id)

# Nothing under so many Hz is left in a sound. Feet and jaws are small and dry; a blow may thump, but not below what a phone plays; notes are left alone.
HIGH = {'step': 350, 'bite': 300, 'grip': 300, 'release': 300, 'take': 300, 'eat': 300, 'hop': 300, 'signal': 600, 'call': 600, 'sense': 400, 'wings-open': 400, 'wings-fold': 400, 'spider-tap': 900, 'nest-crumb': 400,
        'nest-scuffle': 350, 'beetle-step': 220, 'put': 200, 'lands': 170, 'landing': 220, 'hurt': 160, 'die': 160, 'spider-rush': 160, 'web-hold': 200, 'swim': 200, 'drink': 200, 'reserve': 180, 'worm-slide': 180, 'nest-drip': 220,
        'back': 150, 'grow': 80, 'level': 80, 'quest': 80, 'lesson': 80, 'wings': 160, 'fly': 150, 'nest-tone': 60}
# And nothing over so many: nestmates behind a wall of soil are dull.
LOW = {'nest-scuffle': 2400}
# Two seconds of patter that are cut into single patters, and how many of those are kept.
PATTERS, PIECES = ('step-', 'beetle-step', 'spider-tap'), 5
# What goes round and round: how long its loop is, s, how long its end is laid over its beginning, and its MP3's bits a second. Everything else has 96k.
LOOPS = {'nest-tone': (14, 2.0, '64k'), 'wings': (4, 0.5, '80k'), 'fly': (4, 0.5, '64k')}
# Of two takes of a loop that stand about as still, the one with more of what a wing really is: a beat with a body to it. By the numbers of both.
PREFER = {'wings': 1}
# The nest's tone came out nearly half under 150 Hz, where a phone plays nothing: so it leans, 6 dB less for every halving of pitch under this.
LEANS = {'nest-tone': 150}
# How faint, dB under its loudest, something at the beginning of a take may be and still be where the sound begins. A grip begins with small slips.
BEGINS = {'grip': -22}
# Silence written after every single sound, s: an MP3 smears what it has over a fortieth of a second, and that needs somewhere to die away.
AFTER = 0.03

def high_of(id):
    return next(v for k, v in sorted(HIGH.items(), key=lambda kv: -len(kv[0])) if id.startswith(k))

def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)

def heard(path, loop=None):
    """A file as the game hears it (`Fx.ts`): of a single sound, without the silence an MP3 begins and ends with; of a loop, once round, its end joined to its beginning."""
    back = read(path)
    if loop is None:
        on = np.flatnonzero(np.abs(back) > np.abs(back).max() * 0.004); back = back[max(0, on[0] - 16):on[-1] + int(RATE * 0.004)].copy()
        return ends(back, 16 / RATE, 0.004)
    a, n, j = int(IN * RATE), int(loop * RATE), int(0.15 * RATE); w = np.arange(1, j + 1) / j
    back[a + n - j:a + n] = back[a + n - j:a + n] * (1 - w) + back[a - j:a] * w
    return back[a:a + n]

def written(x, path, bits, loud, peak, loop=None):
    """Written, read back, and written again a little louder or softer: an MP3 doesn't come out quite as loud as what went in."""
    pad = np.zeros(0 if loop is not None else int(AFTER * RATE))
    for _ in range(3):
        write(np.concatenate([x, pad]), path, bits); back = heard(path, loop)
        x = x * min(10 ** (loud / 20) / loudest(back), peak / np.abs(back).max())
    return back

def write(x, path, bits):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-i', '-', '-c:a', 'libmp3lame', '-b:a', bits, '-write_xing', '1', path], input=x.astype(np.float32).tobytes(), check=True)

def wav(x, path):
    data = x.astype('<f4').tobytes(); head = b'RIFF' + (36 + len(data)).to_bytes(4, 'little') + b'WAVEfmt ' + (16).to_bytes(4, 'little') + (3).to_bytes(2, 'little') + (1).to_bytes(2, 'little')
    open(path, 'wb').write(head + RATE.to_bytes(4, 'little') + (RATE * 4).to_bytes(4, 'little') + (4).to_bytes(2, 'little') + (32).to_bytes(2, 'little') + b'data' + len(data).to_bytes(4, 'little') + data)

def passed(x, kind, hz, order=4):
    return sosfilt(butter(order, hz, kind, fs=RATE, output='sos'), x)

def envelope(x, ms=2):
    """How loud it is, a thousand times a second."""
    w = int(RATE * ms / 1000); c = np.concatenate([[0], np.cumsum(x ** 2)]); hop = RATE // 1000
    i = np.arange(0, len(x) - w, hop)
    return np.sqrt((c[i + w] - c[i]) / w)

def loudest(x):
    w = min(len(x), int(RATE * 0.03)); c = np.concatenate([[0], np.cumsum(x ** 2)])
    return np.sqrt((c[w:] - c[:-w]).max() / w)

def shares(x):
    X = np.abs(np.fft.rfft(x)) ** 2; f = np.fft.rfftfreq(len(x), 1 / RATE); t = X.sum() + 1e-20
    return X[f < 150].sum() / t, X[(f >= 200) & (f < 600)].sum() / t, X[f >= 1500].sum() / t

def flat_tops(x):
    """Samples that sit on the ceiling in a row: a take that was clipped."""
    top = np.abs(x) >= np.abs(x).max() * 0.995
    return int((top[1:] & top[:-1]).sum())

def floor_of(e):
    return np.percentile(e, 10)

def trimmed(x, begins=-14, tail=0.03):
    """
    From where the sound itself begins to a little after it is last heard, with a soft end. ElevenLabs often puts a faint tick a tenth of a second before the
    sound that was asked for: with that left in, a bite would be heard after her jaws have shut. So it begins at the first thing that is nearly as loud as the loudest.
    """
    e = envelope(x); top = e.max(); gate = max(top * 10 ** (-30 / 20), min(floor_of(e) * 3, top * 10 ** (-18 / 20))); over = e > gate; parts = []; i = 0
    while i < len(over):
        if not over[i]: i += 1; continue
        j = i
        while j < len(over) and (over[j] or over[j:j + 50].any()): j += 1
        parts.append((i, j, e[i:j].max())); i = j + 1
    first = next(k for k, (_, _, most) in enumerate(parts) if most >= top * 10 ** (begins / 20))
    a = max(0, parts[first][0] * RATE // 1000 - int(RATE * 0.0015)); b = min(len(x), parts[-1][1] * RATE // 1000 + int(RATE * tail))
    return ends(x[a:b].copy(), 0.0005, min(0.012, (b - a) / RATE / 3)), parts[first][0], len(parts) - first

def ends(x, begin, end):
    n, m = int(RATE * begin), int(RATE * end)
    if n > 0: x[:n] *= np.linspace(0, 1, n)
    if m > 0: x[-m:] *= np.linspace(1, 0, m) ** 2
    return x

def levelled(x, loud, peak):
    return x * min(10 ** (loud / 20) / loudest(x), peak / np.abs(x).max())

def patters(x):
    """Single patters out of a run of them: each from where it rises out of the quiet to where it has died away or the next begins."""
    e = envelope(x, 3); top = np.percentile(e, 99.5); low = floor_of(e); gate = max(top * 10 ** (-22 / 20), low * 3)
    over = e > gate; pieces = []; i = 0
    while i < len(over):
        if not over[i]: i += 1; continue
        j = i
        # Feet that come down within a fortieth of a second of each other are one patter.
        while j < len(over) and (over[j] or over[j:j + 25].any()): j += 1
        a, b = max(0, i - 2), min(len(e), j + 18)
        if 12 <= b - a <= 140: pieces.append(x[a * RATE // 1000:b * RATE // 1000].copy())
        i = j + 1
    return [ends(p, 0.0005, min(0.01, len(p) / RATE / 3)) for p in pieces]

def steadiest(x, seconds):
    """The stretch in which nothing stands out."""
    hop = RATE // 4; n = int(seconds * RATE); e = np.array([np.sqrt((x[i:i + hop] ** 2).mean()) for i in range(0, len(x) - hop, hop)]); w = int(seconds * 4)
    if len(e) <= w + 2: return x[:n], 0.0
    best = min(range(1, len(e) - w - 1), key=lambda i: e[i:i + w].max() / max(1e-12, np.median(e[i:i + w])))
    return x[best * hop:best * hop + n], dB(e[best:best + w].max() / np.median(e[best:best + w]))

def looped(x, seconds, blend):
    """A stretch whose end has become its beginning, and a little of the beginning again after it: the game loops from `IN` to `IN` + its length."""
    stretch, stands = steadiest(x, seconds + blend); b = int(blend * RATE); n = len(stretch) - b
    t = np.linspace(0, np.pi / 2, b)
    y = stretch[:n].copy(); y[:b] = stretch[:b] * np.sin(t) + stretch[n:n + b] * np.cos(t)
    return np.concatenate([y, y[:int(MORE * RATE)]]), n / RATE, stands

table_text = open(TABLE).read(); table = json.loads(table_text); peak = table['peak']
asked = json.load(open(os.path.join(HERE, 'scripts', 'sounds.json')))
os.makedirs(OUT, exist_ok=True); os.makedirs(CHECK, exist_ok=True)
for old in os.listdir(OUT): os.remove(os.path.join(OUT, old))
listing, report, size = [], [], 0

for one in asked:
    id, key = one['id'], camel(one['id']); row = table['sounds'][key]; high = high_of(id); takes = []; notes = []
    for n in range(1, one['takes'] + 1):
        path = os.path.join(RAW, f'{id}-{n}.mp3')
        if not os.path.exists(path): notes.append(f'{n}: not there'); continue
        raw = read(path); e = envelope(raw); low, mid, top = shares(raw); there = (e > e.max() * 10 ** (-40 / 20)).mean()
        why = None
        if flat_tops(raw) > 12: why = f'clipped flat ({flat_tops(raw)} samples on the ceiling)'
        elif there < 0.04 and id.startswith(PATTERS): why = f'next to nothing in it (heard for {100 * there:.0f}% of its length)'
        elif low > 0.55 and id not in LOOPS: why = f'{100 * low:.0f}% of it is under 150 Hz: a phone would not play it'
        x = passed(raw, 'highpass', high)
        if id in LEANS: x = passed(x, 'highpass', LEANS[id], 1)
        if id in LOW: x = passed(x, 'lowpass', LOW[id])
        takes.append(dict(n=n, x=x, why=why, low=low, mid=mid, top=top))
    kept = [t for t in takes if t['why'] is None]
    for t in takes:
        if t['why'] is not None: notes.append(f"{t['n']}: out, {t['why']}")
    files = []
    if id in LOOPS:
        seconds, blend, bits = LOOPS[id]
        # One take is enough of what goes round and round: the one that stands stillest.
        made = [(looped(t['x'], seconds, blend), t) for t in kept]
        (y, length, stands), t = next((m for m in made if m[1]['n'] == PREFER.get(id)), min(made, key=lambda m: m[0][2]))
        for (_, _, s), other in made:
            if other is not t: notes.append(f"{other['n']}: not used, " + (f'it stands less still ({s:.1f} dB against {stands:.1f})' if s > stands else f'it has less body to it, though it stands as still ({s:.1f} dB against {stands:.1f})'))
        files.append((levelled(y, row['loud'], peak), bits, f"take {t['n']}")); row['loop'] = round(length, 3)
    elif id.startswith(PATTERS):
        pieces = [(p, t['n']) for t in kept for p in patters(t['x'])]
        if pieces:
            loud = np.array([dB(loudest(p)) for p, _ in pieces]); order = np.argsort(np.abs(loud - np.median(loud)))[:PIECES]
            hiss = {t['n']: dB(floor_of(envelope(t['x'], 3))) for t in kept}
            notes.append(f'{len(pieces)} patters found, the {len(order)} nearest the middle in loudness kept (within {np.abs(loud[order] - np.median(loud)).max():.1f} dB of it, the faintest {min(loud[i] - hiss[pieces[i][1]] for i in order):.0f} dB over its take’s own hiss)')
            files += [(levelled(pieces[i][0], row['loud'], peak), '96k', f'take {pieces[i][1]}') for i in sorted(order)]
    else:
        for t in kept:
            y, at, parts = trimmed(t['x'], BEGINS.get(id, -14), 0.06 if high <= 100 else 0.03)
            files.append((levelled(y, row['loud'], peak), '96k', f"take {t['n']}"))
            if at > 60: notes.append(f"{t['n']}: begins {at} ms into what was made")
    row['takes'] = len(files)
    for i, (y, bits, of) in enumerate(files, 1):
        path = os.path.join(OUT, f'{id}-{i}.mp3'); back = written(y, path, bits, row['loud'], peak, row.get('loop')); size += os.path.getsize(path)
        name = f'{key}-{i}.wav'; wav(back, os.path.join(CHECK, name))
        listing.append(dict(id=key, take=i, file=name, of=of, **{k: v for k, v in row.items() if k != 'loop'}, loop='loop' in row))
    report.append((id, one['takes'], len(files), ', '.join(of for _, _, of in files), '; '.join(notes)))

# Only the number of takes and the length of a loop are written back, row by row, so the table stays as it was written.
for key, row in table['sounds'].items():
    def renew(m):
        line = re.sub(r'"takes": \d+', f'"takes": {row["takes"]}', m.group(0)); line = re.sub(r', "loop": [\d.]+', '', line)
        return line.replace(' }', f', "loop": {row["loop"]} }}') if 'loop' in row else line
    table_text = re.sub(rf'    "{key}": \{{[^\n]*\}}', renew, table_text)
open(TABLE, 'w').write(table_text)
json.dump(listing, open(os.path.join(CHECK, 'list.json'), 'w'))
print(f"{'sound':14s} {'made':>4s} {'kept':>4s}  from")
for id, made, kept, of, notes in report: print(f"{id:14s} {made:4d} {kept:4d}  {of}{'  [' + notes + ']' if notes else ''}")
print(f'{len(listing)} files, {size / 1024:.0f} kB in all, in public/audio/sfx. Sounds with nothing kept: {[r[0] for r in report if r[2] == 0] or "none"}')
