"""Packs the City RS model (.glb) into city.bin: python3 -I convert-city.py model.glb city.bin

Drops textures, turns the car to face +x, scales it to 4.553 m and groups triangles by what they are.
File: uint32 header length, JSON header, then int16 positions (x4), int8 normals (x4) and uint16 indices per part.
"""
import json, struct, sys
import numpy as np

raw = open(sys.argv[1], 'rb').read()
n = struct.unpack('<I', raw[12:16])[0]
g, blob = json.loads(raw[20:20 + n]), raw[28 + n:]

def read(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]
    kind = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a['componentType']]
    w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; item = kind().itemsize * w
    start = v.get('byteOffset', 0) + a.get('byteOffset', 0); step = v.get('byteStride') or item
    rows = np.frombuffer(blob, np.uint8, step * (a['count'] - 1) + item, start)
    pick = np.arange(a['count'])[:, None] * step + np.arange(item)
    return np.frombuffer(rows[pick].tobytes(), kind).reshape(-1, w)

def matrix(x):
    if 'matrix' in x: return np.array(x['matrix'], float).reshape(4, 4).T
    m = np.eye(4); q = x.get('rotation', [0, 0, 0, 1]); a, b, c, d = q
    m[:3, :3] = np.array([[1-2*(b*b+c*c), 2*(a*b-c*d), 2*(a*c+b*d)], [2*(a*b+c*d), 1-2*(a*a+c*c), 2*(b*c-a*d)], [2*(a*c-b*d), 2*(b*c+a*d), 1-2*(a*a+b*b)]]) * np.array(x.get('scale', [1, 1, 1]))
    m[:3, 3] = x.get('translation', [0, 0, 0]); return m

ROLE = {0: 'spoiler', 6: 'paint', 7: 'glass', 8: 'black', 9: 'badge', 10: 'chrome', 11: 'chrome', 12: 'black', 13: 'lamp', 24: 'mark'}
ROLE.update({i: 'tail' for i in range(14, 21)})
ROLE.update({i: 'black' for i in range(1, 6)})  # bumper fins
parts = []
def walk(i, m):
    x = g['nodes'][i]; m = m @ matrix(x)
    for p in g['meshes'][x['mesh']]['primitives'] if 'mesh' in x else []:
        k = p['material']
        pos = read(p['attributes']['POSITION']) @ m[:3, :3].T + m[:3, 3]
        nor = read(p['attributes']['NORMAL']) @ np.linalg.inv(m[:3, :3])
        parts.append([k, pos, nor / np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9), read(p['indices']).ravel()])
    for c in x.get('children', []): walk(c, m)
for r in g['scenes'][g.get('scene', 0)]['nodes']: walk(r, np.eye(4))

turn = np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]], float)  # model faces +z; the app wants +x
shell = np.vstack([p[1] for p in parts if p[0] == 6]) @ turn.T
scale = 4.553 / np.ptp(shell[:, 0])
every = np.vstack([p[1] for p in parts]) @ turn.T * scale
shift = np.array([-(shell[:, 0].max() + shell[:, 0].min()) / 2 * scale, -every[:, 1].min(), -(shell[:, 2].max() + shell[:, 2].min()) / 2 * scale])
out = {}
def put(name, pos, nor, idx, centre=None):
    out.setdefault(name, [[], [], [], 0, centre])
    o = out[name]; o[0].append(pos); o[1].append(nor); o[2].append(idx.astype(np.uint32) + o[3]); o[3] += len(pos)
seen, wheels = set(), {}
for k, pos, nor, idx in parts:
    pos, nor = pos @ turn.T * scale + shift, nor @ turn.T
    if k in ROLE:
        role = ROLE[k]
        if role == 'badge':  # door handles are painted, the badges are chrome
            tri = idx.reshape(-1, 3); side = np.abs(pos[tri][:, :, 2]).min(1) > .6
            put('paint', pos, nor, tri[side].ravel()); put('chrome', pos, nor, tri[~side].ravel())
        else: put(role, pos, nor, idx)
        continue
    c = (pos.max(0) + pos.min(0)) / 2; at = ('F' if c[0] > 0 else 'R') + ('R' if c[2] > 0 else 'L')
    kind = ['rim', 'edge', 'tyre'][(k - 21) % 4] if k < 24 else ['rim', 'edge', 'tyre'][(k - 25) % 3]
    if (kind, at) not in seen: wheels.setdefault(at, {})[kind] = (pos, nor, idx, c)  # the source repeats some wheels
    seen.add((kind, at))
# The source wheels sit slightly crooked: straighten each and place them evenly.
mid = lambda f, axis: np.mean([abs(w['tyre'][3][axis]) for a, w in wheels.items() if a[0] in f])
for at, w in wheels.items():
    tyre, c = w['tyre'][0], w['tyre'][3]
    axis = np.linalg.svd(tyre - tyre.mean(0), full_matrices=False)[2][2]; axis *= np.sign(axis[2])
    v = np.cross(axis, [0, 0, 1]); K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    R = np.eye(3) + K + K @ K / (1 + axis[2])
    hub = np.array([mid(at[0], 0) * (1 if at[0] == 'F' else -1), mid('FR', 1), .755 * (1 if at[1] == 'R' else -1)])
    print(at, 'tilt', round(float(np.degrees(np.arccos(axis[2]))), 1), np.round(hub, 3))
    for kind, (pos, nor, idx, _) in w.items(): put(kind + at, (pos - c) @ R.T, nor @ R.T, idx, hub)

head, body = [], b''
for name, (p, q, i, _, c) in out.items():
    p, q, i = np.vstack(p), np.vstack(q), np.concatenate(i)
    used, i = np.unique(i, return_inverse=True); p, q = p[used], q[used]
    key = np.hstack([np.round(p * 8000), np.round(q * 127)]).astype(np.int16)
    key, back = np.unique(key, axis=0, return_inverse=True); i = back.ravel()[i.ravel()]
    assert len(key) < 65536
    head.append({'name': name, 'v': len(key), 'i': len(i), 'at': None if c is None else [round(float(v), 4) for v in c]})
    body += np.hstack([key[:, :3], np.zeros((len(key), 1), np.int16)]).astype('<i2').tobytes()
    body += np.hstack([key[:, 3:], np.zeros((len(key), 1), np.int16)]).astype(np.int8).tobytes()
    body += i.astype('<u2').tobytes() + (b'\0\0' if len(i) % 2 else b'')
j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(sys.argv[2], 'wb').write(struct.pack('<I', len(j)) + j + body)
print(len(body), [(h['name'], h['v'], h['i'] // 3) for h in head])
