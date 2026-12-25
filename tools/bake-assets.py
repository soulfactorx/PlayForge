"""외부 오픈소스 그림을 PlayForge 형식으로 굽는다 (개발용, 한 번만).

  python3 -I tools/bake-assets.py <pixel-asset-gen 출력> <nb3 저장소> <pvfx 폴더>

- pixel-asset-gen (MIT): `generate_assets.py --look vivid --scales 1 --no-atlas` 출력
- nb3-pixel-character-craft mannequins/ (CC0): 네발 동물 4종
- PVFX Foundry (CC0, spritecast 저장소에 동봉): 픽셀 효과 253종 → 분류마다 시트 한 장
"""
import base64, glob, json, os, sys
from PIL import Image

pag, nb3, pvfx = sys.argv[1:4]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def rle(px):
    out = bytearray(); i = 0
    while i < len(px):
        n = 1
        while i + n < len(px) and n < 255 and px[i + n] == px[i]: n += 1
        out += bytes((px[i], n)); i += n
    return base64.b64encode(bytes(out)).decode()

def index(frames):
    pal = [None]; seen = {}; out = []
    for f in frames:
        px = []
        for r, g, b, a in f.get_flattened_data():
            if a < 128: px.append(0); continue
            k = (r, g, b)
            if k not in seen: seen[k] = len(pal); pal.append('#%02x%02x%02x' % k)
            px.append(seen[k])
        out.append(px)
    return pal, out

sprites = []
for f in sorted(glob.glob(pag + '/**/*.png', recursive=True)):
    rel = os.path.relpath(f, pag)[:-4]
    if any(s in rel for s in ('atlas', 'player', 'autotile', 'tileset', 'effects/', 'healthbar', 'preview')): continue
    im = Image.open(f).convert('RGBA'); w, h = im.size; n = 1; ms = 200; loop = True
    if os.path.exists(f[:-4] + '.json'):
        j = json.load(open(f[:-4] + '.json'))
        w, h, n = j.get('frame_width', w), j.get('frame_height', h), j.get('frame_count', 1)
        ms, loop = j.get('frame_duration_ms', 200), j.get('loop', True)
    if w != h or w > 48: continue
    cols = im.width // w
    fr = [im.crop((i % cols * w, i // cols * h, i % cols * w + w, i // cols * h + h)) for i in range(n)]
    pal, px = index(fr)
    if len(pal) > 255: print('색이 너무 많음', rel); continue
    sprites.append({'key': 'pack/' + rel.split('/')[-1], 'cat': rel.split('/')[-2 if rel.startswith('char') else 0], 'size': w, 'ms': ms, 'loop': loop, 'palette': pal, 'frames': [rle(p) for p in px]})

# ─── 네발 동물: nb3의 3D 타원체 규칙을 32도트 칸에 0.6배로 다시 그린다 ───
sys.path.insert(0, nb3 + '/tools')
import numpy as np
import build_quad_mannequins as Q

K = 0.58
Base = Q.QuadPixelZCanvas
class Small(Base):
    def __init__(self, cell, foot_y, pitch): super().__init__(32, 27.5, pitch)
    def project(self, wx, wy, wz): return super().project(wx * K, wy * K, wz * K)
    def draw_ellipsoid(self, c, rx, ry, rz, yaw, pid, col, z_bias=0.0):
        super().draw_ellipsoid(c, max(0.9, rx * K), max(0.9, ry * K), max(0.9, rz * K), yaw, pid, col, z_bias)
    def finalize_pixel_art(self, d, head, yaw):
        im = np.array(super().finalize_pixel_art(d, (0, 999, 0), yaw))  # 원본 눈 위치(64칸용)는 쓰지 않는다
        pid = self.pbuf; solid = im[..., 3] > 0; ink = solid & (im[..., 0] < 40)
        far = np.isin(pid, (Q.PID_LF_LEG, Q.PID_LR_LEG, Q.PID_L_EAR))
        out = np.where(solid, 3, 0)                     # 1 선 2 그늘 3 기본 4 밝은 곳 5 주둥이 6 무늬
        up = np.roll(pid, 1, 0) > 0; dn = np.roll(pid, -1, 0) > 0; lf = np.roll(pid, 1, 1) > 0
        body = np.isin(pid, (Q.PID_HEAD, Q.PID_CHEST, Q.PID_RUMP, Q.PID_WAIST, Q.PID_NECK, Q.PID_TAIL))
        out[body & (~up | (~lf & (np.roll(pid, -2, 0) > 0)))] = 4
        out[body & ~dn] = 2
        out[pid == Q.PID_WAIST] = 6
        out[far] = 2
        out[pid == Q.PID_MUZZLE] = 5
        if d == 4: out[(pid == Q.PID_HEAD) & (out == 3)] = 3
        out[ink] = 1
        eyes = {0: [-3, 2], 2: [1]}.get(d, [])
        x, y, z = Q.local_to_world(*head, yaw); hx, hy, _ = self.project(x, y, z)
        for e in eyes:
            ex, ey = int(round(hx + e)), int(round(hy - 1))
            out[ey:ey + 2, ex] = 1
        if d == 0: out[int(round(hy)) + 2, int(round(hx - 1)):int(round(hx)) + 1] = 1
        out[~solid] = 0
        return out
Q.QuadPixelZCanvas = Small
pets = {}
for sp, key in (('cat_chibi', 'cat'), ('dog_shiba', 'dog'), ('teacup_piggy', 'pig'), ('fox_spirit', 'fox')):
    anims = {}
    for kind in ('idle', 'walk', 'run'):
        for d, num, yaw in (('down', 0, 0.0), ('right', 2, 90.0), ('up', 4, 180.0)):
            fr = [Q.build_quad_frame(Q.SPECIES_PRESETS[sp], kind, i, num, yaw) for i in range(8)]
            if kind == 'idle': fr = fr[::2]
            edge = sum(1 for f in fr if f[0].any() or f[-1].any() or f[:, 0].any() or f[:, -1].any())
            if edge: print('가장자리 닿음', key, kind, d, edge)
            anims[f'{kind}_{d}'] = [rle([int(v) for v in f.ravel()]) for f in fr]
    pets[key] = {'size': 32, 'anims': anims}
json.dump({'sprites': sprites, 'pets': pets}, open(ROOT + '/packages/assets/pack.json', 'w'), separators=(',', ':'))
print(len(sprites), list(pets), os.path.getsize(ROOT + '/packages/assets/pack.json') // 1024, 'KB')

info = {e['id']: e for e in json.load(open(pvfx + '/index.json'))['effects']}
idx = {}; total = 0
for cat in sorted({k.split('/')[0] for k in info}):
    rows = []
    for id_ in sorted(k for k in info if k.startswith(cat + '/')):
        m = json.load(open(f'{pvfx}/{id_}/manifest.json')); im = Image.open(f'{pvfx}/{id_}/sheet.png').convert('RGBA')
        fr = [im.crop((s['sheet']['x'], s['sheet']['y'], s['sheet']['x'] + s['sheet']['width'], s['sheet']['y'] + s['sheet']['height'])) for s in m['frames']]
        bb = [f.getbbox() for f in fr if f.getbbox()]
        x0, y0, x1, y1 = min(b[0] for b in bb), min(b[1] for b in bb), max(b[2] for b in bb), max(b[3] for b in bb)
        rows.append((id_, m, [f.crop((x0, y0, x1, y1)) for f in fr], x0, y0, x1 - x0, y1 - y0))
    # 효과마다 한 줄 띠, 너무 길면 여러 줄로
    W = 2048; y = 0; place = []
    for r in rows:
        per = max(1, W // r[5]); lines = -(-len(r[2]) // per); place.append((r, y, per)); y += lines * r[6]
    out = Image.new('RGBA', (W, y))
    for (id_, m, fr, x0, y0, w, h), y, per in place:
        for i, f in enumerate(fr): out.paste(f, (i % per * w, y + i // per * h))
        ds = [round(s['duration']['numerator_ms'] / s['duration']['denominator']) for s in m['frames']]
        idx[id_] = {'n': info[id_]['name'], 't': info[id_].get('tags', []), 'y': y, 'w': w, 'h': h, 'c': per, 'f': len(fr), 'ms': ds[0] if len(set(ds)) == 1 else ds, 'p': [m['pivot'][0] - x0, m['pivot'][1] - y0], 'loop': m['loop_mode'] != 'none'}
    p = f'{ROOT}/packages/app/public/pvfx/{cat}.png'; out.save(p, optimize=True); total += os.path.getsize(p)
# 한글 이름 (분류마다 차례대로)
ko = {l.split(':', 1)[0]: l.rstrip().split(':', 1)[1].split(';') for l in open(ROOT + '/tools/pvfx-ko.txt') if ':' in l}
seen = {}
for id_, e in idx.items():
    c = id_.split('/')[0]
    e['k'] = ko[c][seen.get(c, 0)]
    seen[c] = seen.get(c, 0) + 1
json.dump(idx, open(ROOT + '/packages/app/public/pvfx/index.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(idx), 'effects', total // 1024, 'KB')
