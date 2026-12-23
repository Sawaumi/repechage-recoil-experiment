#!/usr/bin/env python3
"""
Build all 23 game-ready decal assets (43 PNGs total) under textures/decals/:
  - 20 armor decals (5 tiers × [1 blocked + 3 penetrated]): albedo 512×512 RGBA + normal 256×256 RGB
  - 1 flesh bullet hole: albedo 512×512 RGBA
  - 2 wall/floor blood splatters: albedo 512×512 RGBA

Also renders a visual contact sheet over dark olive / charcoal / sand swatches.

Source provenance (17 direct AI originals, 6 derived/synthesized while image-gen quota was 429):
  - Direct AI (17):
      lv1_kevlar_pen_01..03, lv1_kevlar_blk_01,
      lv2_metal_pen_01..03,  lv2_metal_blk_01,
      lv3_ceramic_pen_01..03, lv3_ceramic_blk_01,
      lv4_alloy_pen_01..02,  lv4_alloy_blk_01,
      lv5_composite_pen_01,  lv5_composite_blk_01
  - Derived variants (3): lv4_alloy_pen_03, lv5_composite_pen_02..03 (polar/domain warp)
  - Synthesized (3):      flesh_hole_01, blood_splat_01..02 (high-res organic arterial patterns)

Any file in textures/decals/ can be hot-swapped with a future AI generation using the exact same name
(or by adding the source path to AI_SOURCES below and re-running this script).
"""
import math
import os
import sys
from collections import deque
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "textures", "decals")
ART_DIR = r"C:\Users\Administrator\.gemini\antigravity\brain\85fe2766-0fb7-4e91-8c93-8afac50461c8"
ART_DIR_V2 = r"C:\Users\Administrator\.gemini\antigravity\brain\b578ebf8-6400-40da-a9ee-87b4ab0aa48d"
SHEET_PATH = os.path.join(ART_DIR_V2, "decal_processed_sheet_v2.png")

ALBEDO_SIZE = 512
NORMAL_SIZE = 256

AI_SOURCES = {
    # Lv1 Kevlar (4/4 AI)
    "lv1_kevlar_pen_01": os.path.join(ART_DIR, "lv1_kevlar_pen_01_1797967094574.jpg"),
    "lv1_kevlar_pen_02": os.path.join(ART_DIR, "lv1_kevlar_pen_02_1797967102792.jpg"),
    "lv1_kevlar_pen_03": os.path.join(ART_DIR, "lv1_kevlar_pen_03_1797967091611.jpg"),
    "lv1_kevlar_blk_01": os.path.join(ART_DIR_V2, "lv1_kevlar_blk_01_1798061943830.jpg"),
    # Lv2 Metal (4/4 AI)
    "lv2_metal_pen_01": os.path.join(ART_DIR, "decal_lv2_metal.png"),
    "lv2_metal_pen_02": os.path.join(ART_DIR_V2, "lv2_metal_pen_02_1798061985168.jpg"),
    "lv2_metal_pen_03": os.path.join(ART_DIR_V2, "lv2_metal_pen_03_1798061984111.jpg"),
    "lv2_metal_blk_01": os.path.join(ART_DIR_V2, "lv2_metal_blk_01_1798061927619.jpg"),
    # Lv3 Ceramic (4/4 AI)
    "lv3_ceramic_pen_01": os.path.join(ART_DIR, "decal_lv3_ceramic.png"),
    "lv3_ceramic_pen_02": os.path.join(ART_DIR_V2, "lv3_ceramic_pen_02_1798061985484.jpg"),
    "lv3_ceramic_pen_03": os.path.join(ART_DIR_V2, "lv3_ceramic_pen_03_1798061997106.jpg"),
    "lv3_ceramic_blk_01": os.path.join(ART_DIR_V2, "lv3_ceramic_blk_01_1798061928381.jpg"),
    # Lv4 Alloy (3/4 AI; pen_03 derived fallback)
    "lv4_alloy_pen_01": os.path.join(ART_DIR, "decal_lv4_alloy.png"),
    "lv4_alloy_pen_02": os.path.join(ART_DIR_V2, "lv4_alloy_pen_02_1798061984137.jpg"),
    "lv4_alloy_blk_01": os.path.join(ART_DIR_V2, "lv4_alloy_blk_01_1798061928704.jpg"),
    # Lv5 Composite (2/4 AI; pen_02..03 derived fallback)
    "lv5_composite_pen_01": os.path.join(ART_DIR, "decal_lv5_composite.png"),
    "lv5_composite_blk_01": os.path.join(ART_DIR_V2, "lv5_composite_blk_01_v3_1798061959126.jpg"),
}

NORMAL_STRENGTH = {
    "lv1_kevlar": 1.9,
    "lv2_metal": 3.5,
    "lv3_ceramic": 3.1,
    "lv4_alloy": 3.9,
    "lv5_composite": 2.9,
}


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / np.maximum(1e-6, e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def radial_edge_fade(size, r0=0.80, r1=0.97):
    y, x = np.mgrid[0:size, 0:size]
    nx = (x - (size - 1) * 0.5) / ((size - 1) * 0.5)
    ny = (y - (size - 1) * 0.5) / ((size - 1) * 0.5)
    r = np.sqrt(nx * nx + ny * ny)
    return 1.0 - smoothstep(r0, r1, r)


def sobel_grad(lum):
    gx = (
        -1 * np.roll(np.roll(lum, 1, 0), 1, 1)
        + 1 * np.roll(np.roll(lum, 1, 0), -1, 1)
        - 2 * np.roll(lum, 1, 1)
        + 2 * np.roll(lum, -1, 1)
        - 1 * np.roll(np.roll(lum, -1, 0), 1, 1)
        + 1 * np.roll(np.roll(lum, -1, 0), -1, 1)
    ) * 0.25
    gy = (
        -1 * np.roll(np.roll(lum, 1, 0), 1, 1)
        - 2 * np.roll(lum, 1, 0)
        - 1 * np.roll(np.roll(lum, 1, 0), -1, 1)
        + 1 * np.roll(np.roll(lum, -1, 0), 1, 1)
        + 2 * np.roll(lum, -1, 0)
        + 1 * np.roll(np.roll(lum, -1, 0), -1, 1)
    ) * 0.25
    gx[0, :] = gx[-1, :] = gx[:, 0] = gx[:, -1] = 0
    gy[0, :] = gy[-1, :] = gy[:, 0] = gy[:, -1] = 0
    return gx, gy


def exterior_flood_fill(traversable):
    h, w = traversable.shape
    visited = np.zeros((h, w), dtype=bool)
    q = deque()

    def push(r, c):
        if traversable[r, c] and not visited[r, c]:
            visited[r, c] = True
            q.append((r, c))

    for c in range(w):
        push(0, c)
        push(h - 1, c)
    for r in range(h):
        push(r, 0)
        push(r, w - 1)

    while q:
        r, c = q.popleft()
        if r > 0 and traversable[r - 1, c] and not visited[r - 1, c]:
            visited[r - 1, c] = True
            q.append((r - 1, c))
        if r + 1 < h and traversable[r + 1, c] and not visited[r + 1, c]:
            visited[r + 1, c] = True
            q.append((r + 1, c))
        if c > 0 and traversable[r, c - 1] and not visited[r, c - 1]:
            visited[r, c - 1] = True
            q.append((r, c - 1))
        if c + 1 < w and traversable[r, c + 1] and not visited[r, c + 1]:
            visited[r, c + 1] = True
            q.append((r, c + 1))

    return visited


def blur_array(arr, radius):
    img = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), mode="L")
    img = img.filter(ImageFilter.GaussianBlur(radius=radius))
    return np.asarray(img, dtype=np.float32) / 255.0


def bilinear_sample(arr, sx, sy):
    h, w, _ = arr.shape
    sx = np.clip(sx, 0.0, w - 1.001)
    sy = np.clip(sy, 0.0, h - 1.001)
    x0 = np.floor(sx).astype(np.int32)
    y0 = np.floor(sy).astype(np.int32)
    x1 = np.minimum(x0 + 1, w - 1)
    y1 = np.minimum(y0 + 1, h - 1)
    fx = (sx - x0)[:, :, None]
    fy = (sy - y0)[:, :, None]
    top = arr[y0, x0] * (1.0 - fx) + arr[y0, x1] * fx
    bot = arr[y1, x0] * (1.0 - fx) + arr[y1, x1] * fx
    return top * (1.0 - fy) + bot * fy


def domain_warp_variant(rgb_img, seed, rot_deg, flip_x, sx_scale=1.0, sy_scale=1.0, contrast=1.0, tint=(1.0, 1.0, 1.0)):
    """Apply smooth asymmetric polar/domain warp before alpha extraction for organic distinct variants."""
    rng = np.random.default_rng(seed)
    arr = np.asarray(rgb_img.convert("RGB"), dtype=np.float32)
    if flip_x:
        arr = arr[:, ::-1, :].copy()
    h, w, _ = arr.shape
    cx, cy = (w - 1) * 0.5, (h - 1) * 0.5

    # Measure border bg so warped edges stay clean #808080
    ring = np.concatenate([
        arr[:12, :, :].reshape(-1, 3),
        arr[-12:, :, :].reshape(-1, 3),
        arr[:, :12, :].reshape(-1, 3),
        arr[:, -12:, :].reshape(-1, 3),
    ], axis=0)
    bg = np.median(ring, axis=0)

    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    dx = (x - cx) / (cx * sx_scale)
    dy = (y - cy) / (cy * sy_scale)

    ang = math.radians(rot_deg)
    ca, sa = math.cos(ang), math.sin(ang)
    rx = dx * ca - dy * sa
    ry = dx * sa + dy * ca

    r = np.sqrt(rx * rx + ry * ry)
    theta = np.arctan2(ry, rx)

    # Multi-lobe organic radial warp, strongest mid-radius and tapering cleanly to edges & center
    p1, p2, p3 = rng.uniform(0, 2 * math.pi, size=3)
    a1 = rng.uniform(0.06, 0.105)
    a2 = rng.uniform(0.045, 0.085)
    a3 = rng.uniform(0.025, 0.055)
    twist = rng.uniform(-0.18, 0.18) * smoothstep(0.10, 0.72, r) * (1.0 - smoothstep(0.72, 0.96, r))

    lobe = 1.0 + a1 * np.cos(2.0 * theta + p1) + a2 * np.cos(3.0 * theta + p2) + a3 * np.cos(5.0 * theta + p3)
    env = smoothstep(0.06, 0.22, r) * (1.0 - smoothstep(0.78, 0.96, r))
    r_src = r * (1.0 + (lobe - 1.0) * env)
    th_src = theta + twist

    src_x = cx + r_src * np.cos(th_src) * cx
    src_y = cy + r_src * np.sin(th_src) * cy

    out = bilinear_sample(arr, src_x, src_y)
    # Apply subtle contrast/tint ONLY relative to background so #808080 stays untouched
    diff = out - bg[None, None, :]
    dmag = np.sqrt(np.sum(diff * diff, axis=2))
    mask = smoothstep(6.0, 20.0, dmag)[:, :, None]
    adjusted = np.clip((out - 128.0) * contrast + 128.0, 0.0, 255.0)
    adjusted = np.clip(adjusted * np.array(tint, dtype=np.float32)[None, None, :], 0.0, 255.0)
    out = out * (1.0 - mask) + adjusted * mask
    return Image.fromarray(out.astype(np.uint8), mode="RGB")


def make_blocked_source(rgb_img, tier_key, seed=42):
    """
    Transform a penetrated 1024×1024 AI master into a shallow non-penetrated (BLOCKED) decal:
    preserve the authentic outer oxidation ring, scratches, cracks, and frayed fibers,
    while replacing the deep black central cavity with a shallow bruised surface dent.
    """
    rng = np.random.default_rng(seed)
    arr = np.asarray(rgb_img.convert("RGB"), dtype=np.float32)
    h, w, _ = arr.shape
    cx, cy = (w - 1) * 0.5, (h - 1) * 0.5
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = (x - cx) / cx
    ny = (y - cy) / cy
    r = np.sqrt(nx * nx + ny * ny)
    theta = np.arctan2(ny, nx)

    # Fine isotropic grain for natural texture inside shallow dent
    noise_low = blur_array(rng.random((h, w), dtype=np.float32), 2.5)
    noise_hi = rng.random((h, w), dtype=np.float32) - 0.5
    lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]

    # Sample annular reference color just outside the hole for seamless blending
    ring_map = {
        "lv1_kevlar": (0.20, 0.30, 0.15, (148, 128, 88), 0.72),
        "lv2_metal": (0.18, 0.28, 0.17, (142, 148, 154), 0.90),
        "lv3_ceramic": (0.23, 0.34, 0.21, (218, 216, 208), 0.88),
        "lv4_alloy": (0.19, 0.29, 0.18, (132, 138, 148), 0.86),
        "lv5_composite": (0.23, 0.35, 0.21, (108, 112, 116), 0.84),
    }
    r_in, r_out, fill_r, fallback_col, overall_scale = ring_map[tier_key]

    # Slight radial compression so blocked marks feel tighter & less blown out
    ring_sample_r = np.clip(r_in + (r_out - r_in) * (0.25 + 0.65 * noise_low), r_in, r_out)
    sx = cx + np.cos(theta) * ring_sample_r * cx
    sy = cy + np.sin(theta) * ring_sample_r * cy
    sampled = bilinear_sample(arr, sx, sy)

    # Irregular wavy mask around the central cavity
    wobble = 1.0 + 0.10 * np.cos(3 * theta + 0.7) + 0.06 * np.cos(5 * theta - 1.1)
    fill_mask = (1.0 - smoothstep(fill_r * 0.58 * wobble, fill_r * 1.18 * wobble, r))[:, :, None]

    # Shallow concave dimple shading (very gentle compared to deep black hole!)
    dimple = -22.0 * np.exp(-(r * r) / (fill_r * fill_r * 0.42)) + 16.0 * (nx * 0.55 - ny * 0.65) * np.exp(-(r * r) / (fill_r * fill_r * 0.55))

    if tier_key == "lv1_kevlar":
        # Bruised woven tan/charcoal fibers, no puncture hole
        weave = (np.sin(x * 0.95) * np.sin(y * 0.95)) * 12.0
        base = sampled * 0.55 + np.array(fallback_col, dtype=np.float32)[None, None, :] * 0.45
        fill_rgb = np.clip(base + weave[:, :, None] + dimple[:, :, None] * 0.65 + noise_hi[:, :, None] * 14.0, 0, 255)
        # Soften dark scorch & black center pixels heavily
        out = arr * (1.0 - fill_mask) + fill_rgb * fill_mask
        dark_hole = (lum < 48.0) & (r < 0.24)
        out = np.where(dark_hole[:, :, None], out * 0.35 + np.array([108, 92, 66], dtype=np.float32)[None, None, :] * 0.65, out)

    elif tier_key == "lv2_metal":
        # Shallow brushed silver-steel bruised dent + slight copper rub smear
        brushed = blur_array(rng.random((h, w), dtype=np.float32), 0.7)
        streak = (np.sin((rx := nx * 0.8 + ny * 0.6) * 95.0) * 8.0 + (brushed - 0.5) * 24.0)
        base = sampled * 0.40 + np.array(fallback_col, dtype=np.float32)[None, None, :] * 0.60
        copper_rub = np.exp(-((r - fill_r * 0.62) ** 2) / 0.0028) * 0.30
        copper = np.array([182, 118, 72], dtype=np.float32)[None, None, :]
        fill_rgb = base * (1.0 - copper_rub[:, :, None]) + copper * copper_rub[:, :, None]
        fill_rgb = np.clip(fill_rgb + dimple[:, :, None] + streak[:, :, None], 0, 255)
        out = arr * (1.0 - fill_mask) + fill_rgb * fill_mask

    elif tier_key == "lv3_ceramic":
        # Cracked chalky white alumina ceramic surface (no black shattered cavity!)
        base = sampled * 0.32 + np.array(fallback_col, dtype=np.float32)[None, None, :] * 0.68
        # Irregular jagged hairline cracks using a PIL overlay so they look organic, never spoked
        crack_im = Image.new("L", (w, h), 0)
        cdraw = ImageDraw.Draw(crack_im)
        n_cracks = 8
        for i in range(n_cracks):
            ang = i * (2 * math.pi / n_cracks) + rng.uniform(-0.35, 0.35)
            px, py = cx + rng.uniform(-18, 18), cy + rng.uniform(-18, 18)
            pts = [(px, py)]
            cur_a = ang
            for step in range(5):
                cur_a += rng.uniform(-0.48, 0.48)
                seg_l = rng.uniform(fill_r * cx * 0.16, fill_r * cx * 0.30)
                px += math.cos(cur_a) * seg_l
                py += math.sin(cur_a) * seg_l
                pts.append((px, py))
                if step == 2 and rng.random() < 0.7:
                    b_a = cur_a + rng.choice([-1, 1]) * rng.uniform(0.55, 1.05)
                    bx, by = px + math.cos(b_a) * seg_l * 0.85, py + math.sin(b_a) * seg_l * 0.85
                    cdraw.line([(px, py), (bx, by)], fill=int(rng.integers(140, 210)), width=2)
            cdraw.line(pts, fill=int(rng.integers(165, 235)), width=int(rng.integers(2, 4)))
        cracks = (np.asarray(crack_im.filter(ImageFilter.GaussianBlur(radius=0.6)), dtype=np.float32) / 255.0)
        fill_rgb = np.clip(base + dimple[:, :, None] * 0.50 + noise_hi[:, :, None] * 18.0 - cracks[:, :, None] * 105.0, 0, 255)
        out = arr * (1.0 - fill_mask) + fill_rgb * fill_mask

    elif tier_key == "lv4_alloy":
        # Minimal tight dimpled titanium spot preserving 100% of vivid heat-blued/bronze ring & scratches
        base = np.array([148, 154, 166], dtype=np.float32)[None, None, :] * 0.65 + sampled * 0.35
        heat_ring = np.exp(-((r - fill_r * 0.85) ** 2) / 0.0022)
        blue_tint = np.array([86, 118, 186], dtype=np.float32)[None, None, :]
        bronze_tint = np.array([176, 128, 84], dtype=np.float32)[None, None, :]
        ox_mix = (0.5 + 0.5 * np.sin(theta * 3.0 + 0.5))[:, :, None]
        ox_col = blue_tint * ox_mix + bronze_tint * (1.0 - ox_mix)
        fill_rgb = base * (1.0 - heat_ring[:, :, None] * 0.45) + ox_col * (heat_ring[:, :, None] * 0.45)
        fill_rgb = np.clip(fill_rgb + dimple[:, :, None] * 0.85 + noise_hi[:, :, None] * 16.0, 0, 255)
        out = arr * (1.0 - fill_mask) + fill_rgb * fill_mask

    else:  # lv5_composite
        # Shallow scuffed dark graphite/carbon weave + whitish resin stress-whitening center
        weave = (np.sin(x * 0.55) * np.sin(y * 0.55)) * 18.0
        stress_white = np.exp(-(r * r) / (fill_r * fill_r * 0.72))[:, :, None]
        base = np.array([72, 76, 80], dtype=np.float32)[None, None, :] + weave[:, :, None]
        fill_rgb = np.clip(base * (1.0 - stress_white * 0.42) + np.array([196, 200, 204], dtype=np.float32)[None, None, :] * (stress_white * 0.42) + dimple[:, :, None] * 0.55 + noise_hi[:, :, None] * 14.0, 0, 255)
        out = arr * (1.0 - fill_mask) + fill_rgb * fill_mask

    # Mildly tighten outer radius on blocked hits
    if overall_scale < 0.99:
        ring_border = np.concatenate([arr[:12, :, :].reshape(-1, 3), arr[-12:, :, :].reshape(-1, 3)], axis=0)
        bg = np.median(ring_border, axis=0)
        sx2 = cx + (x - cx) / overall_scale
        sy2 = cy + (y - cy) / overall_scale
        in_bounds = (sx2 >= 0) & (sx2 < w - 1) & (sy2 >= 0) & (sy2 < h - 1)
        scaled = bilinear_sample(out, sx2, sy2)
        out = np.where(in_bounds[:, :, None], scaled, bg[None, None, :])

    return Image.fromarray(out.astype(np.uint8), mode="RGB")


def extract_gray_bg_decal(rgb_img, is_blocked=False, is_kevlar=False):
    arr = np.asarray(rgb_img.convert("RGB"), dtype=np.float32)
    h, w, _ = arr.shape

    ring = np.concatenate([
        arr[:12, :, :].reshape(-1, 3),
        arr[-12:, :, :].reshape(-1, 3),
        arr[:, :12, :].reshape(-1, 3),
        arr[:, -12:, :].reshape(-1, 3),
    ], axis=0)
    bg = np.median(ring, axis=0)

    diff = arr - bg[None, None, :]
    dist = np.sqrt(np.sum(diff * diff, axis=2))
    lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    gx, gy = sobel_grad(lum)
    grad = np.sqrt(gx * gx + gy * gy)

    # Flood-fill only protects SOLID core (higher threshold so faint soot halo stays smooth & feathered!)
    dist_thr = 16.0 if is_blocked else 20.0
    grad_thr = 12.0 if is_blocked else 14.0
    traversable = (dist < dist_thr) & (grad < grad_thr)
    ext_bg = exterior_flood_fill(traversable)

    interior_raw = (~ext_bg).astype(np.float32)
    interior_alpha = blur_array(interior_raw, 1.8)
    interior_alpha = np.maximum(interior_alpha, interior_raw * smoothstep(10.0, 28.0, dist))

    # Smooth feather for soot, white ceramic dust, fine cracks, and stray fibers (no hard gray rim!)
    halo_low = 7.5 if (is_blocked or is_kevlar) else 9.5
    halo_span = 36.0 if (is_blocked or is_kevlar) else 44.0
    halo_alpha = smoothstep(halo_low, halo_low + halo_span, dist) * 0.90
    edge_boost = smoothstep(7.0, 22.0, grad) * smoothstep(4.0, 14.0, dist)
    halo_alpha = np.maximum(halo_alpha, edge_boost * 0.92)

    fade = radial_edge_fade(h, 0.74, 0.95)
    alpha = np.clip(np.maximum(interior_alpha, halo_alpha), 0.0, 1.0) * fade
    if is_blocked and is_kevlar:
        # Tight organic feather around the bruised dent so the woven tan patch melts seamlessly
        y_m, x_m = np.mgrid[0:h, 0:w].astype(np.float32)
        nx_m = (x_m - (w - 1) * 0.5) / ((w - 1) * 0.5)
        ny_m = (y_m - (h - 1) * 0.5) / ((h - 1) * 0.5)
        rr_m = np.sqrt(nx_m * nx_m + ny_m * ny_m)
        th_m = np.arctan2(ny_m, nx_m)
        wob = 1.0 + 0.08 * np.cos(3.0 * th_m + 0.5) + 0.05 * np.cos(5.0 * th_m - 1.2)
        inner_fade = 1.0 - smoothstep(0.18 * wob, 0.48 * wob, rr_m)
        # Keep frayed fibers and soot ring crisp inside fade
        detail_boost = smoothstep(14.0, 42.0, dist) * (1.0 - smoothstep(0.32 * wob, 0.56 * wob, rr_m))
        alpha = np.clip(alpha * np.maximum(inner_fade, detail_boost * 0.85), 0.0, 1.0)
    alpha = np.where(alpha < 0.025, 0.0, alpha)

    # Strong color decontamination on translucent fringe so soot melts seamlessly onto dark/light armor
    a_safe = np.maximum(alpha, 0.28)[:, :, None]
    decont = (arr - bg[None, None, :] * (1.0 - alpha[:, :, None])) / a_safe
    blend_w = np.clip((0.90 - alpha) / 0.65, 0.0, 1.0)[:, :, None]
    rgb_out = np.clip(arr * (1.0 - blend_w) + decont * blend_w, 0.0, 255.0)

    rgba = np.dstack([rgb_out.astype(np.uint8), np.clip(alpha * 255.0, 0, 255).astype(np.uint8)])
    return Image.fromarray(rgba, mode="RGBA"), lum, alpha


def build_normal_map(lum, alpha, strength=3.0, out_size=NORMAL_SIZE, is_blocked=False):
    lum_im = Image.fromarray(np.clip(lum, 0, 255).astype(np.uint8), mode="L").resize(
        (out_size, out_size), Image.Resampling.LANCZOS
    )
    alp_im = Image.fromarray(np.clip(alpha * 255.0, 0, 255).astype(np.uint8), mode="L").resize(
        (out_size, out_size), Image.Resampling.LANCZOS
    )
    lum_f = np.asarray(lum_im, dtype=np.float32) / 255.0
    alp_f = np.asarray(alp_im, dtype=np.float32) / 255.0

    y, x = np.mgrid[0:out_size, 0:out_size]
    nx = (x - (out_size - 1) * 0.5) / ((out_size - 1) * 0.5)
    ny = (y - (out_size - 1) * 0.5) / ((out_size - 1) * 0.5)
    r = np.sqrt(nx * nx + ny * ny)
    pit_depth = 0.05 if is_blocked else 0.28
    pit = -pit_depth * np.exp(-(r * r) / 0.048)

    height = (0.5 + (lum_f - 0.5) * 0.9 + pit) * alp_f + 0.5 * (1.0 - alp_f)
    gx, gy = sobel_grad(height)

    s = strength * (0.34 if is_blocked else 1.0)
    dx = -gx * s
    dy = gy * s
    dz = np.ones_like(dx)
    inv_len = 1.0 / np.sqrt(dx * dx + dy * dy + dz * dz)
    rgb = np.dstack([
        np.clip((dx * inv_len * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((dy * inv_len * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((dz * inv_len * 0.5 + 0.5) * 255.0, 0, 255),
    ]).astype(np.uint8)
    return Image.fromarray(rgb, mode="RGB")


def generate_flesh_hole(size=ALBEDO_SIZE, seed=101):
    """Organic jagged arterial bullet entry wound decal on transparent background."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    cx, cy = (size - 1) * 0.5, (size - 1) * 0.5
    nx = (x - cx) / cx
    ny = (y - cy) / cy
    r = np.sqrt(nx * nx + ny * ny)
    theta = np.arctan2(ny, nx)

    n1 = blur_array(rng.random((size, size), dtype=np.float32), 6.0)
    n2 = blur_array(rng.random((size, size), dtype=np.float32), 2.2)
    n3 = rng.random((size, size), dtype=np.float32)

    wobble = 1.0 + 0.16 * np.cos(3 * theta + 0.4) + 0.11 * np.cos(5 * theta + 2.1) + 0.08 * np.cos(8 * theta - 0.8) + 0.16 * (n2 - 0.5)
    rn = r / np.maximum(0.4, wobble)

    # Outer dark coagulated blood pool + irregular wet rim
    rim_alpha = np.clip((1.0 - smoothstep(0.16, 0.46, rn + (n1 - 0.5) * 0.22)) * 0.94, 0.0, 1.0)
    # Torn fabric/soot edge immediately around puncture
    core_mask = 1.0 - smoothstep(0.08, 0.18, rn)
    void_mask = 1.0 - smoothstep(0.04, 0.105, rn)

    # Color layers: dark arterial crimson outer → glossy bright-ish crimson rim → near-black wound cavity
    outer_col = np.array([68, 4, 7], dtype=np.float32)
    wet_col = np.array([142, 10, 14], dtype=np.float32)
    lip_col = np.array([34, 4, 6], dtype=np.float32)
    hole_col = np.array([8, 2, 3], dtype=np.float32)

    t_wet = smoothstep(0.12, 0.22, rn) * (1.0 - smoothstep(0.24, 0.36, rn))
    rgb = outer_col[None, None, :] * (1.0 - t_wet[:, :, None]) + wet_col[None, None, :] * t_wet[:, :, None]
    rgb = rgb * (1.0 - core_mask[:, :, None]) + lip_col[None, None, :] * core_mask[:, :, None]
    rgb = rgb * (1.0 - void_mask[:, :, None]) + hole_col[None, None, :] * void_mask[:, :, None]
    # Wet micro-texture & tiny specular dots
    rgb = np.clip(rgb + (n2[:, :, None] - 0.5) * 28.0 + (n3[:, :, None] - 0.5) * 10.0, 0, 255)

    # Fine radiating blood droplets
    img = Image.fromarray(np.dstack([rgb.astype(np.uint8), (rim_alpha * 255.0).astype(np.uint8)]), mode="RGBA")
    overlay = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    for _ in range(42):
        ang = rng.uniform(0, 2 * math.pi)
        dist = rng.uniform(0.18, 0.62) * cx
        px = cx + math.cos(ang) * dist
        py = cy + math.sin(ang) * dist
        rad = rng.uniform(1.6, 5.8) * (1.0 - dist / (cx * 0.95))
        red = int(rng.integers(75, 145))
        alp = int(rng.integers(140, 235))
        draw.ellipse([px - rad, py - rad, px + rad, py + rad], fill=(red, 6, 9, alp))
    # 10 tiny radial streak droplets
    for _ in range(12):
        ang = rng.uniform(0, 2 * math.pi)
        d0 = rng.uniform(0.18, 0.34) * cx
        d1 = d0 + rng.uniform(14, 48)
        w0 = rng.uniform(2.0, 4.8)
        x0, y0 = cx + math.cos(ang) * d0, cy + math.sin(ang) * d0
        x1, y1 = cx + math.cos(ang) * d1, cy + math.sin(ang) * d1
        draw.line([x0, y0, x1, y1], fill=(int(rng.integers(85, 138)), 5, 8, int(rng.integers(150, 225))), width=max(1, int(w0)))
        draw.ellipse([x1 - w0 * 0.55, y1 - w0 * 0.55, x1 + w0 * 0.55, y1 + w0 * 0.55], fill=(95, 5, 8, 220))

    img.alpha_composite(overlay)
    # Apply final radial fade safety
    out_arr = np.asarray(img, dtype=np.float32)
    out_arr[:, :, 3] *= radial_edge_fade(size, 0.78, 0.96)
    return Image.fromarray(out_arr.astype(np.uint8), mode="RGBA")


def generate_blood_splat(size=ALBEDO_SIZE, seed=201, fan_bias=0.0):
    """High-velocity arterial blood splatter fan on transparent background."""
    rng = np.random.default_rng(seed)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    cx, cy = size * 0.5, size * 0.5

    # Irregular main coagulated splash lobes
    for i in range(9):
        ang = fan_bias + rng.uniform(-1.5, 1.5)
        dist = rng.uniform(0, size * 0.11)
        ox = cx + math.cos(ang) * dist
        oy = cy + math.sin(ang) * dist
        pts = []
        n_pts = 18
        base_r = rng.uniform(size * 0.055, size * 0.125)
        for k in range(n_pts):
            t = (k / n_pts) * 2 * math.pi
            rr = base_r * (0.72 + 0.45 * rng.random())
            pts.append((ox + math.cos(t) * rr, oy + math.sin(t) * rr))
        red = int(rng.integers(72, 128))
        alp = int(rng.integers(195, 245))
        draw.polygon(pts, fill=(red, int(rng.integers(2, 9)), int(rng.integers(4, 12)), alp))

    # Tapered directional jet streaks with teardrop tips
    n_jets = int(rng.integers(24, 34))
    for i in range(n_jets):
        spread = rng.normal(0.0, 0.85) if i < n_jets * 0.65 else rng.uniform(-math.pi, math.pi)
        ang = fan_bias + spread
        ca, sa = math.cos(ang), math.sin(ang)
        px, py = -sa, ca
        start_r = rng.uniform(size * 0.02, size * 0.11)
        length = rng.uniform(size * 0.08, size * 0.34)
        w0 = rng.uniform(3.0, 12.5)
        w1 = rng.uniform(1.0, 3.8)
        x0, y0 = cx + ca * start_r, cy + sa * start_r
        xm, ym = cx + ca * (start_r + length * 0.65), cy + sa * (start_r + length * 0.65)
        x1, y1 = cx + ca * (start_r + length), cy + sa * (start_r + length)
        curve = rng.uniform(-10.0, 10.0)
        poly = [
            (x0 + px * w0 * 0.5, y0 + py * w0 * 0.5),
            (xm + px * (w0 * 0.25 + curve * 0.04), ym + py * (w0 * 0.25 + curve * 0.04)),
            (x1 + px * w1 * 0.5, y1 + py * w1 * 0.5),
            (x1 - px * w1 * 0.5, y1 - py * w1 * 0.5),
            (xm - px * (w0 * 0.25 - curve * 0.04), ym - py * (w0 * 0.25 - curve * 0.04)),
            (x0 - px * w0 * 0.5, y0 - py * w0 * 0.5),
        ]
        red = int(rng.integers(82, 148))
        alp = int(rng.integers(185, 240))
        col = (red, int(rng.integers(3, 10)), int(rng.integers(5, 13)), alp)
        draw.polygon(poly, fill=col)
        tip_r = w1 * rng.uniform(0.95, 1.9)
        draw.ellipse([x1 - tip_r, y1 - tip_r, x1 + tip_r, y1 + tip_r], fill=col)

    # Fine high-velocity spatter droplets
    for _ in range(95):
        ang = fan_bias + (rng.normal(0.0, 1.1) if rng.random() < 0.65 else rng.uniform(-math.pi, math.pi))
        dist = rng.uniform(size * 0.06, size * 0.43)
        rad = rng.uniform(1.4, 7.2) * (1.0 - 0.45 * (dist / (size * 0.5)))
        dx = cx + math.cos(ang) * dist
        dy = cy + math.sin(ang) * dist
        red = int(rng.integers(78, 152))
        col = (red, int(rng.integers(2, 9)), int(rng.integers(4, 12)), int(rng.integers(150, 238)))
        draw.ellipse([dx - rad, dy - rad, dx + rad, dy + rad], fill=col)

    # Subtle slight blur on alpha for anti-aliased crisp wet edge
    arr = np.asarray(canvas, dtype=np.float32)
    alpha_soft = blur_array(arr[:, :, 3] / 255.0, 0.55)
    alpha_sharp = np.clip((alpha_soft - 0.08) / 0.72, 0.0, 1.0)
    # Darken center slightly for thick coagulated pool depth
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    r = np.sqrt(((x - cx) / cx) ** 2 + ((y - cy) / cy) ** 2)
    depth = 0.68 + 0.32 * smoothstep(0.05, 0.42, r)
    arr[:, :, 0] = np.clip(arr[:, :, 0] * depth, 0, 255)
    arr[:, :, 3] = np.clip(alpha_sharp * radial_edge_fade(size, 0.80, 0.97) * 255.0, 0, 255)
    return Image.fromarray(arr.astype(np.uint8), mode="RGBA")


def save_armor_asset(name, tier_key, src_rgb, is_blocked, entries):
    is_kevlar = tier_key == "lv1_kevlar"
    resized = src_rgb.resize((ALBEDO_SIZE, ALBEDO_SIZE), Image.Resampling.LANCZOS)
    rgba, lum, alpha = extract_gray_bg_decal(resized, is_blocked=is_blocked, is_kevlar=is_kevlar)
    albedo_path = os.path.join(OUT_DIR, f"{name}_albedo.png")
    rgba.save(albedo_path, "PNG", optimize=True)

    strength = NORMAL_STRENGTH[tier_key]
    nrm = build_normal_map(lum, alpha, strength=strength, is_blocked=is_blocked)
    normal_path = os.path.join(OUT_DIR, f"{name}_normal.png")
    nrm.save(normal_path, "PNG", optimize=True)
    entries.append((name, rgba))


def make_contact_sheet(entries, sheet_path):
    tile = 200
    cols = 4
    rows = (len(entries) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tile, rows * tile), (36, 40, 44))
    bg_colors = [(45, 53, 40), (34, 38, 43), (122, 111, 90)]

    for idx, (label, img) in enumerate(entries):
        r, c = idx // cols, idx % cols
        ox, oy = c * tile, r * tile
        canvas = Image.new("RGBA", (tile, tile), (0, 0, 0, 255))
        sw = tile // 3
        for s_i, col in enumerate(bg_colors):
            x0 = s_i * sw
            x1 = tile if s_i == 2 else (s_i + 1) * sw
            canvas.paste(Image.new("RGBA", (x1 - x0, tile), col + (255,)), (x0, 0))
        scaled = img.resize((tile - 10, tile - 10), Image.Resampling.LANCZOS)
        canvas.alpha_composite(scaled, (5, 5))
        sheet.paste(canvas.convert("RGB"), (ox, oy))
        draw = ImageDraw.Draw(sheet)
        draw.rectangle([ox, oy + tile - 19, ox + tile, oy + tile], fill=(12, 14, 18))
        draw.text((ox + 5, oy + tile - 15), label, fill=(235, 240, 245))

    sheet.save(sheet_path, "PNG")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    entries = []

    # 1. Load all available real AI masters
    ai_imgs = {}
    for k, path in AI_SOURCES.items():
        if not os.path.exists(path):
            raise FileNotFoundError(f"Missing AI master: {path}")
        ai_imgs[k] = Image.open(path).convert("RGB")

    # 2. Process all 5 armor tiers (use direct AI source when present, fallback to derived otherwise)
    variant_cfgs = [
        ("02", dict(rot_deg=63.0, flip_x=True, sx_scale=0.95, sy_scale=1.06, contrast=1.05, tint=(1.02, 1.00, 0.98))),
        ("03", dict(rot_deg=-118.0, flip_x=False, sx_scale=1.07, sy_scale=0.93, contrast=0.97, tint=(0.98, 1.00, 1.02))),
    ]
    ai_used = []
    derived_used = []
    for tier_idx, tier_key in enumerate(["lv1_kevlar", "lv2_metal", "lv3_ceramic", "lv4_alloy", "lv5_composite"], start=1):
        master = ai_imgs[f"{tier_key}_pen_01"]
        save_armor_asset(f"{tier_key}_pen_01", tier_key, master, is_blocked=False, entries=entries)
        ai_used.append(f"{tier_key}_pen_01")

        for v_i, (v, cfg) in enumerate(variant_cfgs):
            name = f"{tier_key}_pen_{v}"
            if name in ai_imgs:
                save_armor_asset(name, tier_key, ai_imgs[name], is_blocked=False, entries=entries)
                ai_used.append(name)
            else:
                warped = domain_warp_variant(master, seed=tier_idx * 100 + v_i * 17 + 7, **cfg)
                save_armor_asset(name, tier_key, warped, is_blocked=False, entries=entries)
                derived_used.append(name)

        blk_name = f"{tier_key}_blk_01"
        if blk_name in ai_imgs:
            save_armor_asset(blk_name, tier_key, ai_imgs[blk_name], is_blocked=True, entries=entries)
            ai_used.append(blk_name)
        else:
            blk = make_blocked_source(master, tier_key, seed=tier_idx * 31)
            save_armor_asset(blk_name, tier_key, blk, is_blocked=True, entries=entries)
            derived_used.append(blk_name)

    print(f"Armor AI direct: {len(ai_used)}/20, derived fallback: {len(derived_used)}/20 ({', '.join(derived_used)})")

    # 4. Synthesize flesh hole + 2 blood splatters
    flesh = generate_flesh_hole(ALBEDO_SIZE, seed=301)
    flesh.save(os.path.join(OUT_DIR, "flesh_hole_01_albedo.png"), "PNG", optimize=True)
    entries.append(("flesh_hole_01", flesh))

    splat1 = generate_blood_splat(ALBEDO_SIZE, seed=401, fan_bias=0.35)
    splat1.save(os.path.join(OUT_DIR, "blood_splat_01_albedo.png"), "PNG", optimize=True)
    entries.append(("blood_splat_01", splat1))

    splat2 = generate_blood_splat(ALBEDO_SIZE, seed=402, fan_bias=-0.95)
    splat2.save(os.path.join(OUT_DIR, "blood_splat_02_albedo.png"), "PNG", optimize=True)
    entries.append(("blood_splat_02", splat2))

    make_contact_sheet(entries, SHEET_PATH)
    png_count = len([f for f in os.listdir(OUT_DIR) if f.endswith(".png")])
    print(f"Done: {len(entries)} decal assets ({png_count} PNG files) in {OUT_DIR}")
    print(f"Contact sheet: {SHEET_PATH}")


if __name__ == "__main__":
    main()
