"""
Retrouve la place de chaque visuel exporté de Figma dans l'export de la page entière (même échelle, 1x).
Remplace le JSON de placement : position, taille et ordre des calques (celui du dessus est le mieux visible
là où deux visuels se recouvrent). Corrélation par FFT à 1/4 de la taille, puis affinage au pixel.

  python scripts/measure-layout.py <page.png> <dossier des visuels> <sortie.json> [contrôle.png]

Nécessite numpy et Pillow (pip install numpy pillow).
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

page_path, folder, out_path = sys.argv[1:4]
check_path = sys.argv[4] if len(sys.argv) > 4 else None
K = 4  # facteur de réduction pour la recherche grossière


def on_white(img):
    """RGBA → RGB float sur fond blanc, et l'alpha (0..1)."""
    a = np.asarray(img.convert('RGBA'), dtype=np.float32) / 255.0
    alpha = a[..., 3:4]
    return a[..., :3] * alpha + (1.0 - alpha), alpha[..., 0]


def shrink(x, k):
    h, w = x.shape[0] // k * k, x.shape[1] // k * k
    x = x[:h, :w]
    return x.reshape(h // k, k, w // k, k, *x.shape[2:]).mean(axis=(1, 3))


page_rgb, _ = on_white(Image.open(page_path))
H, W = page_rgb.shape[:2]
page_gray = page_rgb.mean(axis=2)
small = shrink(page_gray, K)
SH, SW = small.shape

files = sorted(p for p in Path(folder).iterdir() if p.suffix.lower() == '.png')
temps = []
for p in files:
    rgb, alpha = on_white(Image.open(p))
    temps.append((p.name, rgb, alpha))

maxh = max(t[1].shape[0] for t in temps) // K + 1
maxw = max(t[1].shape[1] for t in temps) // K + 1
FH, FW = SH + maxh, SW + maxw
F_page = np.fft.rfft2(small, s=(FH, FW))
# Sommes glissantes de l'image (et de son carré) : tables cumulées.
c1 = np.pad(small, ((1, 0), (1, 0))).cumsum(0).cumsum(1)
c2 = np.pad(small * small, ((1, 0), (1, 0))).cumsum(0).cumsum(1)


def window(c, h, w):
    return c[h:, w:] - c[:-h, w:] - c[h:, :-w] + c[:-h, :-w]


results = []
for name, rgb, alpha in temps:
    h, w = rgb.shape[:2]
    entry = {'file': name, 'w': w, 'h': h}
    if h < 4 * K or w < 4 * K:
        # Trop petit pour la recherche grossière (points de quelques px) : recherche directe en vert vif.
        entry.update(x=None, y=None, score=None)
        results.append(entry)
        continue
    t = shrink(rgb.mean(axis=2), K)
    th, tw = t.shape
    corr = np.fft.irfft2(F_page * np.conj(np.fft.rfft2(t, s=(FH, FW))), s=(FH, FW))[: SH - th + 1, : SW - tw + 1]
    ssd = window(c2, th, tw) - 2 * corr + (t * t).sum()
    cands = np.argsort(ssd, axis=None)[:5]
    best = None
    for c in cands:
        y0, x0 = np.unravel_index(c, ssd.shape)
        for dy in range(-K - 2, K + 3):
            for dx in range(-K - 2, K + 3):
                y, x = y0 * K + dy, x0 * K + dx
                if y < 0 or x < 0 or y + h > H or x + w > W:
                    continue
                d = page_rgb[y : y + h, x : x + w] - rgb
                s = float((d * d).mean())
                if best is None or s < best[0]:
                    best = (s, x, y)
    entry.update(x=int(best[1]), y=int(best[2]), score=round(best[0], 5))
    results.append(entry)
    print(f"{name[:46]:46s} {w:5d}x{h:<5d} → x {best[1]:5d} y {best[2]:6d}  écart {best[0]:.5f}", flush=True)

# Ordre des calques : là où deux visuels se recouvrent, celui du dessus ressemble le plus à la page.
placed = [r for r in results if r['x'] is not None]
by_name = {n: (rgb, alpha) for n, rgb, alpha in temps}
above = {r['file']: set() for r in placed}
for i, a in enumerate(placed):
    for b in placed[i + 1 :]:
        x0, y0 = max(a['x'], b['x']), max(a['y'], b['y'])
        x1, y1 = min(a['x'] + a['w'], b['x'] + b['w']), min(a['y'] + a['h'], b['y'] + b['h'])
        if x1 <= x0 or y1 <= y0:
            continue
        pa = by_name[a['file']]
        pb = by_name[b['file']]
        ra = pa[0][y0 - a['y'] : y1 - a['y'], x0 - a['x'] : x1 - a['x']]
        rb = pb[0][y0 - b['y'] : y1 - b['y'], x0 - b['x'] : x1 - b['x']]
        aa = pa[1][y0 - a['y'] : y1 - a['y'], x0 - a['x'] : x1 - a['x']]
        ab = pb[1][y0 - b['y'] : y1 - b['y'], x0 - b['x'] : x1 - b['x']]
        m = (aa > 0.5) & (ab > 0.5)  # les deux opaques : un seul peut être visible
        if m.sum() < 20:
            continue
        ref = page_rgb[y0:y1, x0:x1][m]
        ea = float(((ref - ra[m]) ** 2).mean())
        eb = float(((ref - rb[m]) ** 2).mean())
        if ea < eb:
            above[a['file']].add(b['file'])
        else:
            above[b['file']].add(a['file'])
# Tri : de haut en bas de la page, puis chaque visuel après ceux qu'il recouvre.
order = sorted(placed, key=lambda r: (r['y'], r['x']))
z = {}
def depth(n, seen=()):
    if n in z:
        return z[n]
    z[n] = 0
    z[n] = 1 + max([depth(m, seen + (n,)) for m in above[n] if m not in seen] or [-1])
    return z[n]
for r in order:
    r['z'] = depth(r['file'])
order.sort(key=lambda r: (r['z'], r['y'], r['x']))

json.dump({'page': [W, H], 'items': order + [r for r in results if r['x'] is None]}, open(out_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('écrit', out_path, len(order), 'placés,', len(results) - len(order), 'non placés')

if check_path:
    canvas = np.ones((H, W, 3), dtype=np.float32)
    for r in order:
        rgb, alpha = by_name[r['file']]
        sl = canvas[r['y'] : r['y'] + r['h'], r['x'] : r['x'] + r['w']]
        sl[:] = rgb * alpha[..., None] + sl * (1 - alpha[..., None])
    diff = np.abs(canvas - page_rgb).mean(axis=2)
    vis = np.concatenate([page_rgb, canvas, np.repeat(1 - np.clip(diff * 3, 0, 1)[..., None], 3, axis=2)], axis=1)
    Image.fromarray((vis * 255).astype(np.uint8)).resize((W * 3 // 4, H // 4)).save(check_path)
    print('contrôle', check_path)
