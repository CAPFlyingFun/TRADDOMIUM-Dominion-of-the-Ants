"""THE HOUSEFLY'S SKIN, MENDED (Joshua, 2027-01-01: “it looked like the fly was flat as a pancake”). As it was made, the skin of its abdomen and of its thorax hung on the bones of its WINGS, and the wings had grown into
the back underneath: with every beat they pulled the abdomen flat and a grey sheet out of it. Here the skin of its body is given back to the bones of its body, and the wings are cut free of it behind their hinges; the
small gaps that leaves in its back are closed. Nothing else is changed: no bone, no spot of its skin, no picture.

    python3 scripts/fly-skin.py <old housefly.glb> <new housefly.glb>

Run once, on the file as it was before v3.0.120. It refuses a file that is mended already."""
import json
import struct
import sys

import numpy as np

KIND = {5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
MANY = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

raw = open(sys.argv[1], 'rb').read()
head = struct.unpack('<I', raw[12:16])[0]
gltf = json.loads(raw[20:20 + head])
body = raw[28 + head:]
if gltf['asset'].get('extras', {}).get('mended'):
    sys.exit('this one is mended already')
part = gltf['meshes'][0]['primitives'][0]
at = part['attributes']
view = gltf['accessors'][at['POSITION']]['bufferView']
stride, count = gltf['bufferViews'][view]['byteStride'], gltf['accessors'][at['POSITION']]['count']
start = gltf['bufferViews'][view].get('byteOffset', 0)
verts = np.frombuffer(body, np.uint8, stride * count, start).reshape(count, stride).copy()


def column(name):
    a = gltf['accessors'][at[name]]
    t, o = np.dtype(KIND[a['componentType']]), a.get('byteOffset', 0)
    return np.ndarray((len(verts), MANY[a['type']]), t, verts.data, o, (stride, t.itemsize))


ia = gltf['accessors'][part['indices']]
iv = gltf['bufferViews'][ia['bufferView']]
tris = np.frombuffer(body, KIND[ia['componentType']], ia['count'], iv.get('byteOffset', 0) + ia.get('byteOffset', 0)).reshape(-1, 3).astype(int)
names = [gltf['nodes'][q]['name'] for q in gltf['skins'][0]['joints']]
bones = lambda *n: [names.index(f'Bone_{q:03d}') for q in n]
WING, LEGS = {1: bones(21, 22), -1: bones(23, 24)}, bones(*range(9, 21), *range(25, 49))
BACK = bones(5, 6, 7, 8)

P = column('POSITION').astype(float)
x, y, z, out = P[:, 0], P[:, 1], P[:, 2], np.abs(P[:, 0])

# ── which of it is wing. In the units of the file (13,900 of them are one of the model).
# Behind the thorax the wings lie over the abdomen, and only touch it along the middle.
over = np.where(out > 9000, 3000, np.where(z > -12500, 7450 - out * 0.06, 6900 - out * 0.06))
behind = (z < -4500) & (y > over) & (y < 9200)
# Beside the thorax they begin where it ends; farther on is the hinge, and that stays grown on.
side = np.interp(z, [-4500, -4000, -2000, 0, 2000, 4000, 6000], [2300, 2450, 3900, 4500, 6000, 6900, 7300])
low = np.interp(z, [-4500, 0, 2000, 4000, 6000], [6900, 5700, 5100, 4100, 4100])
HINGE = 2500.0
beside = (z >= -4500) & (z < HINGE) & (out > side) & (y > low) & (y < 9000)
# One bristle or one fold that only just isn't: it goes with the corners it hangs on.
wing = behind | beside
_, spot = np.unique(P, axis=0, return_inverse=True)
spot = spot.ravel()
own = np.zeros(spot.max() + 1)
np.maximum.at(own, spot, wing)
wing = own[spot] > 0

J, W = column('JOINTS_0'), column('WEIGHTS_0')
w = W.astype(float)
w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
on_wing = np.where(np.isin(J, WING[1] + WING[-1]), w, 0).sum(1)
on_leg = np.where(np.isin(J, LEGS), w, 0).sum(1)

# ── what hangs together behind the waist: the legs there are pieces of their own, all the rest is abdomen or wing.
group = np.arange(spot.max() + 1)


def first(a):
    while group[a] != a:
        group[a] = group[group[a]]
        a = group[a]
    return a


far = z < -1000
for a, b, c in tris:
    for p, q in ((a, b), (b, c)):
        if far[p] and far[q]:
            group[first(spot[p])] = first(spot[q])
root = np.array([first(s) for s in spot])
trunk = root[np.argmin(np.where(far & (out < 1000), y, 1e9))]
abdomen = far & (root == trunk) & ~wing

J2, W2 = J.copy(), w.copy()
# Around the hinge the wing takes the skin with it, less and less toward the thorax.
near = (z >= HINGE) & (on_wing > 0)
hold = np.clip((out - np.interp(z, [HINGE, 6000, 12000], [6200, 7000, 7600])) / 1500, 0, 1) * np.clip((11500 - z) / 2500, 0, 1) * np.clip((y - 2800) / 1200, 0, 1) * np.clip((9600 - y) / 800, 0, 1)
hold = hold * hold * (3 - 2 * hold)
for i in np.flatnonzero(wing):
    J2[i], W2[i] = [WING[1 if x[i] > 0 else -1][1], 0, 0, 0], [1, 0, 0, 0]

plain = ~wing
strip = np.zeros_like(w, bool)
strip[plain] = np.isin(J[plain], WING[1] + WING[-1])
strip[abdomen] |= np.isin(J[abdomen], LEGS)
W2[strip] = 0
left = W2.sum(1)
poor = plain & (left < 0.5) & ((on_wing > 0.02) | abdomen)
# Too little of its own left: it does as the good skin beside it does.
for some, good in ((poor & abdomen, abdomen & (left > 0.7)), (poor & ~abdomen, plain & ~abdomen & (left > 0.7))):
    gi = np.flatnonzero(good)
    for i in np.flatnonzero(some):
        mirror = np.array([P[i], P[i] * [-1, 1, 1]])
        d = np.minimum(((P[gi] - mirror[0]) ** 2).sum(1), ((P[gi] - mirror[1]) ** 2).sum(1) + 1e5)
        sums = {}
        for g in gi[np.argsort(d)[:8]]:
            for b, v in zip(J2[g], W2[g] / left[g]):
                b = int(b) if b not in LEGS or P[i][0] * P[g][0] > 0 else names.index('Bone_001')
                sums[b] = sums.get(b, 0) + v
        best = sorted(sums.items(), key=lambda q: -q[1])[:4]
        J2[i], W2[i] = [b for b, _ in best] + [0] * (4 - len(best)), [v for _, v in best] + [0] * (4 - len(best))
W2 /= np.maximum(W2.sum(1, keepdims=True), 1e-9)
# The hinge: a share of it goes with the wing.
for i in np.flatnonzero(near & plain & (hold > 0.004)):
    o = np.argsort(-W2[i])[:3]
    J2[i], W2[i] = [WING[1 if x[i] > 0 else -1][1], *J2[i][o]], [hold[i], *(W2[i][o] / W2[i][o].sum() * (1 - hold[i]))]

whole = np.floor(W2 * 255 + 1e-6)
whole[np.arange(len(whole)), np.argmax(W2, 1)] += 255 - whole.sum(1)
J[:] = np.where(whole > 0, J2, 0)
W[:] = whole.astype(np.uint8)
for more in ('WEIGHTS_1', 'WEIGHTS_2', 'JOINTS_1'):
    if gltf['accessors'][at[more]].get('bufferView') is not None:
        column(more)[:] = 0

# ── the cut: no piece of skin is half wing and half body, nor half of one wing and half of the other.
kind = np.where(wing, np.where(x > 0, 1, 2), 0)
k = kind[tris]
mixed = (k != k[:, :1]).any(1)
# At the front of the cut it stays grown on: that is where the wing turns.
mixed &= ~((z[tris] > HINGE - 900).any(1))
kept = tris[~mixed]
SIDES = ((0, 1), (1, 2), (2, 0))


def rims(some):
    """The edges of this skin that have nothing on their other side, each by where it begins: [(where it ends, its corner there)]."""
    t = spot[some]
    have = {(u[a], u[b]) for u in t for a, b in SIDES}
    found = {}
    for u, q in zip(t, some):
        for a, b in SIDES:
            if u[a] != u[b] and (u[b], u[a]) not in have:
                found.setdefault(u[b], []).append((u[a], q[b]))
    return found


# What has no neighbour on the body's side since then, in rounds, and closed in one plain tone of its rim.
of_body = (kind[kept] == 0).all(1)
open_before = {(a, b) for a, to in rims(tris).items() for b, _ in to}
edges = {a: to for a, to in rims(kept[of_body]).items()}
extra, more, nextv, rounds = [], [], len(verts), []


def close(ring):
    """A ring of corners, in the order that makes its lid face out."""
    global nextv
    copies = verts[ring].copy()
    o = gltf['accessors'][at['TEXCOORD_0']].get('byteOffset', 0)
    copies[:, o:o + 4] = copies[len(ring) // 2, o:o + 4]
    extra.append(copies)
    lo, hi = 0, len(ring) - 1
    while hi - lo > 1:
        more.append((nextv + lo, nextv + lo + 1, nextv + hi))
        lo += 1
        if hi - lo > 1:
            more.append((nextv + lo, nextv + hi - 1, nextv + hi))
            hi -= 1
    nextv += len(ring)
    rounds.append(len(ring))


while edges:
    a = next(iter(edges))
    way, seen = [], {}
    while a in edges:
        seen[a] = len(way)
        b, v = edges[a].pop()
        if not edges[a]:
            del edges[a]
        way.append((a, b, v))
        if b in seen:
            round_ = way[seen[b]:]
            way = way[:seen[b]]
            seen = {q[0]: i for i, q in enumerate(way)}
            if len(round_) >= 3 and not all((q[0], q[1]) in open_before for q in round_):
                close([q[2] for q in round_])
        a = b
    if way and not all((q[0], q[1]) in open_before for q in way):
        print('a rim that is no ring:', len(way), P[[q[2] for q in way]].mean(0).round())

verts = np.concatenate([verts, *extra]) if extra else verts
tris = np.concatenate([kept, np.array(more, int).reshape(-1, 3)])
print(f'{int(wing.sum())} spots of wing, {int(abdomen.sum())} of abdomen, {int(mixed.sum())} pieces cut, {len(rounds)} gaps closed with {len(more)}, {sorted(rounds)[::-1]} corners round')

# ── the back that lay under the wings has their light grey on it: it gets the picture of its own side, a quarter of the way round, ring for ring.
def round_it(p):
    """Where on the abdomen: how far round from the top, as a length, and how far back."""
    axis = np.interp(p[..., 2], [-25000, -17000, -9500, -4000], [-9500, -3200, -750, -500])
    return np.stack([np.arctan2(p[..., 0], p[..., 1] - axis) * 8400, p[..., 2]], -1)


P = column('POSITION').astype(float)
all_abdomen = np.zeros(len(verts), bool)
all_abdomen[:len(abdomen)] = abdomen | ((kind == 0) & (z < -3200) & (y < 7800))
lids = len(tris) - len(more)
c = P[tris].mean(1)
r = round_it(c)
mine = all_abdomen[tris].all(1)
mine[lids:] = c[lids:, 2] < -3600
UNDER = 52 / 180 * np.pi * 8400
grey = mine & (np.abs(r[:, 0]) < UNDER) & (c[:, 2] > -14200) & (c[:, 1] < 7800)
side_ = np.flatnonzero(mine & (np.arange(len(tris)) < lids) & (np.abs(r[:, 0]) > UNDER * 1.05) & (c[:, 2] > -17000))
from_ = r[side_]
uv = column('TEXCOORD_0')
fresh, known = [], {}
ends = np.zeros((len(tris), 3, 2))
for t in np.flatnonzero(grey):
    want = round_it(P[tris[t]]) + [np.pi / 2 * 8400 * 1.02, 0]
    got = None
    for s_ in side_[np.argsort(((from_ - want.mean(0)) ** 2).sum(1))[:6]]:
        q = round_it(P[tris[s_]])
        m = np.array([q[1] - q[0], q[2] - q[0]]).T
        if abs(np.linalg.det(m)) < 2e4:
            continue
        st = np.linalg.solve(m, (want - q[0]).T).T
        if np.abs(st).max() > 4:
            continue
        u = uv[tris[s_]].astype(float)
        got = np.clip(u[0] + st[:, :1] * (u[1] - u[0]) + st[:, 1:] * (u[2] - u[0]), 0, 65535)
        break
    if got is None:
        got = np.repeat(uv[tris[side_[np.argmin(((from_ - want.mean(0)) ** 2).sum(1))]][:1]].astype(float), 3, 0)
    ends[t] = got
# Corners in one place that want about the same spot of the picture are one corner, so that the lighter shapes can still be made of it.
o = gltf['accessors'][at['TEXCOORD_0']].get('byteOffset', 0)
_, place = np.unique(P, axis=0, return_inverse=True)
place = place.ravel()
for t in np.flatnonzero(grey):
    for i in range(3):
        v = tris[t, i]
        heap = known.setdefault(place[v], [])
        one = next((h for h in heap if np.abs(h[1] - ends[t, i]).max() < 1300), None)
        if one is None:
            one = (len(verts) + len(fresh), ends[t, i])
            heap.append(one)
            copy = verts[v].copy()
            copy[o:o + 4] = np.frombuffer(ends[t, i].round().astype(np.uint16).tobytes(), np.uint8)
            fresh.append(copy)
        tris[t, i] = one[0]
verts = np.concatenate([verts, np.array(fresh)])
print(f'{int(grey.sum())} pieces of its back in its own colours, {len(fresh)} corners')

# ── and written.
for name, i in at.items():
    gltf['accessors'][i]['count'] = len(verts)
ia['count'] = tris.size
blocks, where = [], 0
for i, v in enumerate(gltf['bufferViews']):
    o = v.get('byteOffset', 0)
    data = verts.tobytes() if i == view else tris.astype(KIND[ia['componentType']]).tobytes() if i == ia['bufferView'] else body[o:o + v['byteLength']]
    v['byteOffset'], v['byteLength'] = where, len(data)
    data += b'\0' * (-len(data) % 4)
    blocks.append(data)
    where += len(data)
gltf['buffers'][0]['byteLength'] = where
gltf['asset'].setdefault('extras', {})['mended'] = 'v3.0.120'
text = json.dumps(gltf, separators=(',', ':')).encode()
text += b' ' * (-len(text) % 4)
data = b''.join(blocks)
with open(sys.argv[2], 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(data)) + struct.pack('<II', len(text), 0x4E4F534A) + text + struct.pack('<II', len(data), 0x004E4942) + data)
