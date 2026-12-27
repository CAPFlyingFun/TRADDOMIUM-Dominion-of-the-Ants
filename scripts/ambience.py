"""Makes the loops in public/audio out of the sounds of Joshua's other games: python3 scripts/ambience.py <folder with those repositories>

Each comes out equally loud and without a seam. An MP3 decodes with a few hundredths of a second of silence at either end, so a file that is looped from end to
end ticks. These are periodic instead: the last half second is the first half second again, and the game loops from `IN` to `IN + the loop's length` (src/game/data/sounds.json).
"""
import json, os, subprocess, sys, tempfile
import numpy as np

RATE, BLEND, MORE, LOUD, PEAK = 44100, 2.0, 0.5, -26.0, 0.89
BE, TCS, MB = 'beyond-extinction/artifacts/beyond-extinction/public/assets/audio/ambient-%s.mp3', 'thronemound-colony-sim/public/sfx/%s.mp3', 'traddomium-micro-battle/public/audio/sfx/%s.mp3'
# name: file, from second, seconds
SOUNDS = {n: (BE % n, 0, None) for n in ('ocean', 'beach', 'jungle-light', 'jungle-deep', 'highland', 'crags', 'swamp', 'volcano')}
SOUNDS['tunnel'] = (TCS % 'ambience_tunnel', 0, None)
SOUNDS['night'] = (MB % 'amb_night_outside', None, 32)

def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)

def trim(x):
    loud = np.abs(x).max(axis=1) > 10 ** (-65 / 20)
    i = np.flatnonzero(loud)
    return x[i[0]:i[-1] + 1]

def steadiest(x, seconds):
    """The stretch in which nothing stands out."""
    n, hop = int(seconds * RATE), RATE // 2
    e = np.array([np.sqrt((x[i:i + hop] ** 2).mean()) for i in range(0, len(x) - hop, hop)]); w = int(seconds * 2)
    best = min(range(4, len(e) - w - 4), key=lambda i: e[i:i + w].max() / max(1e-9, np.median(e[i:i + w])))
    return x[best * hop:best * hop + n]

def loudness(x):
    with tempfile.NamedTemporaryFile(suffix='.wav') as f:
        write(x, f.name, [])
        out = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', f.name, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(out[out.rindex('I:') + 2:].split()[0])

def write(x, path, how):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-i', '-', *how, path], input=x.astype(np.float32).tobytes(), check=True)

home, out = sys.argv[1], os.path.join(os.path.dirname(__file__), '..', 'public', 'audio')
for name, (path, start, seconds) in SOUNDS.items():
    x = trim(read(os.path.join(home, path)))
    if seconds is not None: x = steadiest(x, seconds)
    b, m = int(BLEND * RATE), int(MORE * RATE); n = len(x) - b
    t = np.linspace(0, np.pi / 2, b)[:, None]
    y = x[:n].copy(); y[:b] = x[:b] * np.sin(t) + x[n:n + b] * np.cos(t)
    y = np.concatenate([y, y[:m]])
    gain = 10 ** ((LOUD - loudness(y)) / 20); peak = np.abs(y).max() * gain
    y *= gain
    if peak > PEAK: y = np.where(np.abs(y) > PEAK * 0.7, np.sign(y) * (PEAK * 0.7 + PEAK * 0.3 * np.tanh((np.abs(y) - PEAK * 0.7) / (PEAK * 0.3))), y)
    write(y, os.path.join(out, f'{name}.mp3'), ['-c:a', 'libmp3lame', '-b:a', '96k'])
    print(f'{name:13s} loop {n / RATE:7.3f} s  gain {20 * np.log10(gain):+5.1f} dB  peak {peak:.2f}  {os.path.getsize(os.path.join(out, name + ".mp3")) // 1024} kB')
