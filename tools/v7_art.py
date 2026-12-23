"""v7 화면 재질·아이콘·효과·소품 (docs/overhaul/ART_BRIEF.md 끝). 모양은 전부 ComfyUI 생성 그림에서 가져오고
여기서는 잘라 붙이기·펴기·줄이기만 함. 포켓몬 그림은 만들지 않음.
  <ComfyUI .venv python> tools/v7_art.py gen <작업폴더> <묶음: mat|icons|skills|props|fx> [이름...]
  <ComfyUI .venv python> tools/v7_art.py ui|icons|skills|props|fx <작업폴더> [이름=시드...]"""
import io, json, os, subprocess, sys
import cv2
import numpy as np
from PIL import Image
from upscale_sprites import ROOT
from upscale_art import run, graph, no_badge

NEG = "text, letters, numbers, watermark, logo, pokemon, character, person, photo, blurry, frame, border, cropped"
LIGHT = "single light source from upper left"
MAT = {  # 재질 원화
    "ring": f"a thick round ring frame made of polished antique brass with a smooth rounded bevel, perfectly circular, centered, front view, empty flat grey center, hand painted game UI asset, {LIGHT}, plain flat grey background",
    "enamel": f"perfectly smooth deep dark teal lacquer surface filling the whole image, no cracks, soft even gradient, very even, hand painted game UI material, {LIGHT}",
    "gold": f"perfectly smooth warm yellow gold metal sheet filling the whole image, one flat plane, soft satin sheen, very even, hand painted game UI material, {LIGHT}",
    "gem": f"perfectly smooth glossy bright emerald green surface filling the whole image, one flat plane, soft light streaks, very even, hand painted game UI material, {LIGHT}",
    "medallion": f"one blank round medal disc, smooth cream ivory face with a raised gold rim, no engraving, front view, centered, hand painted game UI asset, {LIGHT}, plain flat blue background",
    "well": f"one empty round recessed socket, deep dark teal concave dish with a thin dull brass lip, top view, centered, hand painted game UI asset, {LIGHT}, plain flat grey background",
    "shelf": f"a straight horizontal ornamental brass rail with small round rivets spanning the full width, front view, hand painted game UI asset, {LIGHT}, plain flat dark background",
}
ICONS = {
    "coin": "one thick gold coin with one big embossed star",
    "wave": "one curling blue ocean wave with white foam",
    "medal": "one gold medal disc with a short red ribbon, smooth plain face with a star",
    "monster": "one cute round purple monster face with two small horns and two big eyes",
    "dice": "one ivory dice cube with big red dots",
    "compass": "one round gold compass with one big red and white needle",
    "target": "one round red and white bullseye target with three thick rings",
    "chart": "three thick green bars of increasing height standing side by side, simple bar chart",
    "pause": "a pause symbol made of two thick parallel vertical golden bars",
    "upgrade": "one big fat blue arrow pointing straight up",
    "capsule": "one egg shaped toy capsule, clear top half and purple bottom half",
    "capsules": "two egg shaped toy capsules with clear tops and purple bottoms",
    "flask": "one round bottom potion flask with purple liquid",
    "dumbbell": "one iron dumbbell seen from the side, diagonal",
    "web": "one thick white spider web",
    "card": "one upright playing card with a big red diamond gem in the middle",
    "gem": "one big faceted pink and violet diamond shaped gemstone",
}
FROM_OLD = {"coin": .68, "wave": .6, "upgrade": .65, "capsule": .62, "capsules": .62, "flask": .62, "web": .55, "dumbbell": .65, "dice": .6}  # 지금 아이콘 모양을 밑그림으로
ICON_STYLE = "mobile game UI icon, bold simple chunky shape, thick dark outline, glossy hand painted with volume, saturated colors, bright highlight on upper left, soft shading lower right, centered, plain flat light grey background"
ICON_NEG = NEG + ", photo, realistic, intricate, ornate, filigree, many objects, collection, sprite sheet, shadow on ground"
SKILLS = {  # id: (배경색, 그릴 것)
    "ev_j2b": ("lemon yellow", "one single winged leather running shoe dashing to the right with three long white speed lines behind it"),
    "ev_j3": ("lemon yellow", "one large brass hand bell ringing with curved sound lines"),
    "pk_snipe": ("bright golden yellow", "one long brass sniper telescope sight with red crosshair lens, side view"),
}
PROPS = {
    "bush_tall": "one tall round leafy green shrub, fresh saturated green leaves with light highlights",
    "bush_wide": "one long low hedge of leafy green bushes, fresh saturated green leaves with light highlights, wide shape",
    "mush_purple": "one whole purple mushroom with a short cream stem and a small round violet cap, wide empty margin around it",
}
GLOW = "game visual effect sprite, centered, isolated on pure black background, wide black margin, glowing, crisp painterly, no ground"
FX = {
    "elec_charge": f"a ring of crackling yellow electric arcs circling around an empty dark center, {GLOW}",
    "elec_hit": f"a sharp burst of yellow white lightning bolts exploding outward from a bright center, {GLOW}",
    "elec_shock_loop": f"a few thin scattered jagged yellow electric sparks, mostly empty black, {GLOW}",
    "fire_hit": f"a burst of orange fire flames exploding outward, {GLOW}",
    "water_hit": f"a round splash of bright blue water droplets exploding outward, {GLOW}",
    "grass_hit": f"a burst of bright green leaves and green light exploding outward, {GLOW}",
    "psychic_hit": f"a burst of pink violet swirling energy rings exploding outward, {GLOW}",
}


def gen(work, kind, names):
    if kind == "mat":
        items, seeds, size = MAT, (3, 4, 8), (1024, 1024)
    elif kind == "icons":
        return gen_icons(work, names)
    elif kind == "skills":
        items = {k: f"game skill icon, {w}, one large bold subject filling the center, simple strong silhouette, high contrast, hand painted game art, crisp painterly shading, light from upper left, plain {c} radial gradient background" for k, (c, w) in SKILLS.items()}
        seeds, size = (21, 31, 41, 51), (1024, 1024)
    elif kind == "props":
        items = {k: f"{v}, single game map prop, clean bright hand painted game art, {LIGHT}, plain flat solid light grey background, no ground, no shadow" for k, v in PROPS.items()}
        seeds, size = (5, 6, 7, 8), (1024, 1024)
    else:
        items, seeds, size = FX, (5, 6, 7), (1024, 1024)
    for k, p in items.items():
        if names and k not in names:
            continue
        sz = (1344, 768) if k == "bush_wide" else (768, 1344) if k == "mush_purple" else size
        for s in seeds:
            out = os.path.join(work, f"{k}_{s}.png")
            if not os.path.exists(out):
                run(graph(p, s, size=sz, neg=NEG)).save(out)
                print(k, s, flush=True)


def gen_icons(work, names):
    for k, v in ICONS.items():
        if names and k not in names:
            continue
        init = None
        if k in FROM_OLD:
            old = Image.open(io.BytesIO(subprocess.check_output(["git", "-C", ROOT, "show", f"origin/claude/td-overhaul:assets/icons/{k}.png"]))).convert("RGBA")
            if k == "capsules":
                old = no_badge(old)
            old = old.resize((896, 896), Image.LANCZOS)
            init = Image.new("RGB", (1024, 1024), (200, 200, 200))
            init.paste(old, (64, 64), old)
        for s in (31, 32, 33, 34):
            out = os.path.join(work, f"{k}_{s}.png")
            if not os.path.exists(out):
                run(graph(f"{v}, {ICON_STYLE}", s, FROM_OLD.get(k, 1.0), init, neg=ICON_NEG)).save(out)
                print(k, s, flush=True)


def load(work, k, seed):
    return np.asarray(Image.open(os.path.join(work, f"{k}_{seed}.png")).convert("RGB")).astype(np.float32)


def cut(im, holes=False):
    """단색 바탕 그림에서 물건만 (GrabCut). 반환: RGBA uint8, 내용에 맞춰 자름"""
    a = im.clip(0, 255).astype(np.uint8)
    lab = cv2.cvtColor(a, cv2.COLOR_RGB2LAB).astype(np.float32)
    edge = np.concatenate([lab[:16].reshape(-1, 3), lab[-16:].reshape(-1, 3), lab[:, :16].reshape(-1, 3), lab[:, -16:].reshape(-1, 3)])
    d = np.sqrt(((lab - np.median(edge, 0)) ** 2).sum(-1))
    m = np.where(d > 28, cv2.GC_PR_FGD, cv2.GC_PR_BGD).astype(np.uint8)
    m[d < 7] = cv2.GC_PR_BGD
    m[:12] = m[-12:] = cv2.GC_BGD
    m[:, :12] = m[:, -12:] = cv2.GC_BGD
    cv2.grabCut(a[..., ::-1].copy(), m, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
    fg = np.isin(m, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab_, st, _ = cv2.connectedComponentsWithStats(fg)
    big = st[1:, cv2.CC_STAT_AREA].max()
    fg = np.isin(lab_, [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > big * .04]).astype(np.uint8)
    if not holes:
        fg = cv2.drawContours(np.zeros_like(fg), cv2.findContours(fg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0], -1, 1, -1)
    al = cv2.GaussianBlur(cv2.erode(fg, np.ones((3, 3), np.uint8)).astype(np.float32), (0, 0), 1.2)
    rgb = cv2.inpaint(a, (al < .98).astype(np.uint8), 4, cv2.INPAINT_TELEA)
    x, y, w, h = cv2.boundingRect((al > .1).astype(np.uint8))
    return np.dstack([rgb, al * 255]).astype(np.uint8)[y:y + h, x:x + w]


def shrink(rgba, w, h):
    p = rgba.astype(np.float32) / 255
    p[..., :3] *= p[..., 3:]
    s = cv2.resize(p, (w, h), interpolation=cv2.INTER_AREA).clip(0, 1)
    al = s[..., 3:]
    col = np.where(al > 1e-3, s[..., :3] / np.maximum(al, 1e-3), 0)
    return (np.dstack([col, al]).clip(0, 1) * 255).round().astype(np.uint8)


def fit(rgba, W, H, pad=4, bottom=False):
    h, w = rgba.shape[:2]
    k = min((W - pad * 2) / w, (H - pad * 2) / h)
    s = shrink(rgba, max(1, round(w * k)), max(1, round(h * k)))
    out = np.zeros((H, W, 4), np.uint8)
    y = H - pad - s.shape[0] if bottom else (H - s.shape[0]) // 2
    x = (W - s.shape[1]) // 2
    out[y:y + s.shape[0], x:x + s.shape[1]] = s
    return out


def save(rgba, rel):
    path = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray(rgba, "RGBA").quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG).save(path, optimize=True)
    print(rel, rgba.shape[1], rgba.shape[0], flush=True)


# ---------- 화면 재질 ----------
RING = (510, 505, 327, .58)  # ring_3 원화에서 잰 중심 x·y, 바깥 반지름, 안/바깥 비율


def plate(W, H, radius, rim, ringim, fill, shade=True, S=4, fill_crop=64):
    """생성한 놋쇠 고리를 둥근 네모 둘레로 펴서(빛 방향 유지) 테두리를 만들고 안은 생성 재질로 채움"""
    cx, cy, r, q = RING
    w, h, R, B = W * S, H * S, radius * S, rim * S
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32) + .5
    nx = xx - np.clip(xx, R, w - R)
    ny = yy - np.clip(yy, R, h - R)
    d = R - np.hypot(nx, ny)  # 바깥 가장자리에서 안쪽으로 거리
    th = np.arctan2(ny, nx)
    flat = (np.abs(nx) < 1e-3) & (np.abs(ny) < 1e-3)  # 모서리 반경보다 안쪽(테두리 > 반경 인 경우)
    if flat.any():
        side = np.stack([xx, w - xx, yy, h - yy])
        th[flat] = np.array([np.pi, 0, -np.pi / 2, np.pi / 2])[side.argmin(0)][flat]
        d[flat] = side.min(0)[flat]
    t = np.clip(d / B, 0, 1)
    ratio = .985 + (q + .015 - .985) * t
    metal = cv2.remap(ringim, (cx + np.cos(th) * ratio * r).astype(np.float32), (cy + np.sin(th) * ratio * r).astype(np.float32), cv2.INTER_LINEAR)
    body = cv2.resize(fill[fill_crop:fill.shape[0] - fill_crop, fill_crop:fill.shape[1] - fill_crop], (w, h), interpolation=cv2.INTER_AREA) if fill is not None else np.zeros((h, w, 3), np.float32)
    if fill is not None:
        body = cv2.GaussianBlur(body, (0, 0), sigmaX=w * .12, sigmaY=S * .6)  # 가로로 늘려도 티 안 나게
        body = body * .75 + body.mean((0, 1)) * .25
        if shade:
            v = yy / h
            body = body * (1.22 - .44 * v)[..., None]
            body *= (1 - .38 * np.clip(1 - (d - B) / (B * .7), 0, 1))[..., None]  # 테두리 바로 안 그늘
    m = np.clip((B - d) + .5, 0, 1)[..., None] if fill is not None else np.ones((h, w, 1))
    rgb = metal * m + body * (1 - m)
    al = np.clip(d + .5, 0, 1)
    if fill is None:
        al = al * np.clip(B - d + .5, 0, 1)
    else:  # 가장 바깥 어두운 테
        rgb *= (1 - .45 * np.clip(1 - d / (S * 1.2), 0, 1))[..., None]
    return shrink(np.dstack([rgb.clip(0, 255), al * 255]).astype(np.uint8), W, H)


def round_cut(im, size):
    c = cut(im)
    return fit(c, size, size, 1)


def ui(work, seeds):
    s = lambda k: load(work, k, seeds.get(k, 3))
    ring, enamel = s("ring"), s("enamel")
    save(plate(96, 96, 22, 9, ring, enamel), "assets/ui/panel_9s.png")
    save(plate(96, 48, 24, 7, ring, enamel), "assets/ui/pill_9s.png")
    save(plate(96, 96, 22, 8, ring, (s("gold")[230:620, 220:700] * (1.45, 1.32, .9)).clip(0, 255).astype(np.float32), fill_crop=0), "assets/ui/btn_gold_9s.png")
    save(plate(128, 64, 22, 9, ring, s("gem")), "assets/ui/btn_go_9s.png")
    r = plate(128, 128, 63, 17, ring, None)
    save(r, "assets/ui/ring_skill.png")
    cd = r.astype(np.float32)
    g = cd[..., :3] @ np.array([.3, .59, .11], np.float32)
    cd[..., :3] = (g[..., None] * .8 + cd[..., :3] * .2) * .55
    save(cd.astype(np.uint8), "assets/ui/ring_skill_cd.png")
    save(round_cut(s("medallion"), 64), "assets/ui/medallion.png")
    save(round_cut(s("well"), 64), "assets/ui/well.png")
    band = load(work, "shelf", seeds.get("shelf", 8))[404:540, 40:-40]  # 난간 한 줄
    seg = np.asarray(Image.fromarray(band.astype(np.uint8)).resize((512, 24), Image.LANCZOS))
    seg = np.dstack([seg, np.full((24, 512), 255, np.uint8)])
    save(np.concatenate([seg, seg[:, ::-1]], 1), "assets/ui/shelf.png")


PICK = {"coin": 32, "wave": 33, "medal": 33, "monster": 32, "dice": 33, "compass": 34, "target": 34, "chart": 34, "pause": 31,
        "upgrade": 31, "capsule": 45, "capsules": 45, "flask": 33, "dumbbell": 32, "web": 31, "card": 31, "gem": 32}


def icons(work, seeds):
    for k in ICONS:
        im = load(work, k, seeds.get(k, PICK[k])) if k == "web" else None
        if k == "web":  # 가는 흰 줄을 굵히고 어두운 테를 깔아 작게 봐도 읽히게
            line = np.clip((im.mean(-1) - 204) / 22, 0, 1)
            line = cv2.dilate(line, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (27, 27)))
            rim = cv2.dilate(line, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)))
            yy = np.linspace(0, 1, 1024)[:, None, None]
            body = np.array((250, 252, 255)) * (1 - yy) + np.array((150, 170, 205)) * yy
            col = body * line[..., None] + np.array((25, 35, 60)) * (1 - line[..., None])
            x, y, w, h = cv2.boundingRect((rim > .3).astype(np.uint8))
            c = np.dstack([col, rim * 255]).astype(np.uint8)[y:y + h, x:x + w]
        else:
            c = cut(load(work, "capsule" if k == "capsules" else k, seeds.get(k, PICK[k])))
        if k == "capsules":  # 낱개 캡슐 두 개를 겹쳐 놓아 한 세트로
            h, w = c.shape[:2]
            two = Image.new("RGBA", (w * 8 // 5, h * 11 // 10))
            two.alpha_composite(Image.fromarray(c, "RGBA"), (w * 3 // 5, 0))
            two.alpha_composite(Image.fromarray(c, "RGBA"), (0, h // 10))
            c = np.asarray(two)
        if k == "pause":  # 생성한 막대 하나를 나란히 둘
            gap = np.zeros((c.shape[0], c.shape[1] * 2 // 3, 4), np.uint8)
            c = np.concatenate([c, gap, c], 1)
        save(fit(c, 128, 128, 3), f"assets/icons/{k}.png")


SKILL_PICK = {"ev_j3": 41, "pk_snipe": 41}
PROP_PICK = {"bush_tall": 63, "bush_wide": 7, "mush_purple": 6}


def dash(work):
    """질주: 생성한 화살표의 촉만 오른쪽으로 눕혀 세 개 겹침 (배경도 생성 그림)"""
    bg = Image.fromarray(load(work, "dashbg", 3).astype(np.uint8)).resize((256, 256), Image.LANCZOS).convert("RGBA")
    arrow = Image.fromarray(cut(load(work, "upgrade", 31)), "RGBA")
    head = arrow.crop((0, 0, arrow.width, int(arrow.height * .56))).rotate(-90, expand=True)
    head = head.resize((round(head.width * 120 / head.height), 120), Image.LANCZOS)
    for x in (52, 102, 152):
        bg.alpha_composite(head, (x, 68))
    return bg.convert("RGB")


def skills(work, seeds):
    """테두리는 지금 아이콘 것 그대로, 안쪽 그림만 새로"""
    for k in SKILLS:
        rel = f"assets/icons/sk_{k}.png"
        old = np.asarray(Image.open(io.BytesIO(subprocess.check_output(["git", "-C", ROOT, "show", f"origin/claude/td-overhaul:{rel}"]))).convert("RGBA")).astype(np.float32)
        if k == "ev_j2b":
            a = dash(work)
        else:
            a = Image.fromarray(load(work, k, seeds.get(k, SKILL_PICK[k])).astype(np.uint8)).crop((80, 80, 944, 944)).resize((256, 256), Image.LANCZOS)
        yy, xx = np.mgrid[0:256, 0:256] + .5
        hole = np.clip(104 - np.hypot(xx - 128, yy - 128) + .5, 0, 1)[..., None]
        old[..., :3] = np.asarray(a) * hole + old[..., :3] * (1 - hole)
        save(old.astype(np.uint8), rel)


def props(work, seeds):
    for k in PROPS:
        rel = f"assets/props/{k}.png"
        W, H = Image.open(os.path.join(ROOT, rel)).size
        c = cut(load(work, k, seeds.get(k, PROP_PICK[k])))
        if k == "bush_wide":  # 가로로 긴 자리라 생성한 울타리 두 토막을 겹쳐 이음
            h, w = c.shape[:2]
            two = Image.new("RGBA", (w * 7 // 4, h))
            two.alpha_composite(Image.fromarray(c, "RGBA"), (w * 3 // 4, 0))
            two.alpha_composite(Image.fromarray(c, "RGBA"), (0, 0))
            c = np.asarray(two)
        save(fit(c, W, H, 3, bottom=True), rel)


# ---------- 효과 ----------
def glow_rgba(im):
    """검은 바탕 그림 → 밝기를 투명도로"""
    a = np.clip((im.max(-1) - 34) / 190, 0, 1)
    yy, xx = np.mgrid[0:im.shape[0], 0:im.shape[1]] / (im.shape[0] / 2) - 1
    a *= np.clip((1 - np.hypot(xx, yy)) / .18, 0, 1)
    col = np.clip(im / np.maximum(a, .05)[..., None], 0, 255)
    col = np.minimum(col, im * 1.6)
    return np.dstack([col, a * 255]).clip(0, 255).astype(np.float32)


def warp(rgba, scale, rot, alpha, hole=0.0):
    n = rgba.shape[0]
    M = cv2.getRotationMatrix2D((n / 2, n / 2), rot, scale)
    p = rgba / 255
    p = np.dstack([p[..., :3] * p[..., 3:], p[..., 3]])
    o = cv2.warpAffine(p.astype(np.float32), M, (n, n), flags=cv2.INTER_LINEAR)
    if hole:
        yy, xx = np.mgrid[0:n, 0:n] / (n / 2) - 1
        o *= np.clip((np.hypot(xx, yy) - hole) / .2, 0, 1)[..., None]
    o *= alpha
    al = o[..., 3:]
    col = np.where(al > 1e-3, o[..., :3] / np.maximum(al, 1e-3), 0)
    return np.dstack([col, al]).clip(0, 1) * 255


HIT = [(.42, 1, 0), (.68, 1, 0), (.86, 1, 0), (.96, .97, .1), (1.03, .86, .24), (1.08, .66, .38), (1.12, .44, .52), (1.16, .22, .66)]  # 크기, 진하기, 가운데 비움


FX_PICK = {"elec_charge": (14, 11, 12), "elec_hit": (7,), "elec_shock_loop": (11, 12, 14), "fire_hit": (11,),
           "water_hit": (11,), "grass_hit": (7,), "psychic_hit": (7,)}


def fx(work, seeds):
    for k in FX:
        imgs = [cv2.resize(glow_rgba(load(work, k, s)), (512, 512), interpolation=cv2.INTER_AREA) for s in ([seeds[k]] if k in seeds else FX_PICK[k])]
        if k.endswith("loop"):
            frames = [warp(imgs[i % len(imgs)], .92 + .08 * (i % 2), i * 60, 1) for i in range(6)]
        elif k.endswith("charge"):
            frames = [warp(imgs[(i // 2) % len(imgs)], .72 + .035 * i, -i * 45, .45 + .55 * i / 7) for i in range(8)]
        else:
            frames = [warp(imgs[0], s, i * 4, a, h) for i, (s, a, h) in enumerate(HIT)]
        sheet = np.concatenate([shrink(f.astype(np.uint8), 128, 128) for f in frames], 1)
        save(sheet, f"assets/v6/fx/{k}.png")
    m = {"electric": {"charge": {"src": "elec_charge.png", "frames": 8, "fps": 24, "size": 64},
                      "hit": {"src": "elec_hit.png", "frames": 8, "fps": 24, "size": 56},
                      "shock": {"src": "elec_shock_loop.png", "frames": 6, "fps": 16, "size": 48}}}
    for t in ("fire", "water", "grass", "psychic"):
        m[t] = {"hit": {"src": f"{t}_hit.png", "frames": 8, "fps": 24, "size": 56}}
    with open(os.path.join(ROOT, "assets/v6/fx/manifest.json"), "w", newline="\n") as f:
        json.dump(m, f, indent=2)


if __name__ == "__main__":
    cmd, work = sys.argv[1], sys.argv[2]
    os.makedirs(work, exist_ok=True)
    if cmd == "gen":
        gen(work, sys.argv[3], sys.argv[4:])
    else:
        {"ui": ui, "icons": icons, "skills": skills, "props": props, "fx": fx}[cmd](work, {a.split("=")[0]: int(a.split("=")[1]) for a in sys.argv[3:]})
