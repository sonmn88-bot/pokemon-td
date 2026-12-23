"""스킬트리 칸 아이콘 54장 (docs/overhaul/ART_BRIEF.md). 그림·테두리 모두 ComfyUI 로 생성.
  <ComfyUI .venv python> tools/skill_icons.py frames <폴더> | art <폴더> [시드] [id...] | build <폴더> [id=시드...]
art 는 <폴더>/<id>_<시드>.png 원화를 만들고, build 는 테두리를 씌워 assets/icons/sk_<id>.png 로 저장."""
import os, sys
import cv2
import numpy as np
from PIL import Image
from upscale_sprites import ROOT
from upscale_art import run, graph

Y, O, B = "bright golden yellow", "deep orange", "royal blue"
G, N, P = "warm antique gold", "emerald green", "rose pink"
F, E, W = "fiery red orange", "lemon yellow", "sky blue"

# id: (배경색, 그릴 것)
ICONS = {
    "pk_crit": (Y, "a red and white bullseye target shattered in the middle by a jagged impact burst"),
    "pk_chain": (Y, "three small blue marbles joined by a thick white zigzag lightning bolt jumping from one to the next"),
    "pk_snipe": (Y, "one long wooden arrow with red feathers piercing through two apples in a row, side view"),
    "pk_bolt": (Y, "a thundercloud striking the ground with one huge lightning bolt and a circular shockwave"),
    "pk_god": (Y, "a golden royal crown with a big lightning bolt rising out of it"),
    "pk_spd": (O, "a glowing battery overheating with sparks bursting from the top"),
    "pk_rng": (O, "one red U shaped horseshoe magnet with silver tips"),
    "pk_series": (O, "three metal batteries standing side by side connected by one copper wire"),
    "pk_rx": (O, "a row of falling dominoes with sparks jumping between them"),
    "pk_focus": (O, "a magnifying glass with a brass handle burning a bright dot of light"),
    "pk_stun": (B, "three big yellow five pointed stars circling in a ring, dizzy"),
    "pk_field": (B, "a brown rope fishing net bag with square mesh and round weights"),
    "pk_static": (B, "a red balloon with crackling white static sparks all over it"),
    "pk_store": (B, "a glass jar holding two bright captured lightning bolts, cork lid"),
    "pk_out": (B, "a broken dark light bulb, black glass with cracked filament"),
    "pk_L01": (f"half {Y} half {O}", "one big silver tuning fork vibrating with curved sound wave lines"),
    "pk_L12": (f"half {O} half {B}", "a spider web made of glowing electric wires"),
    "pk_L20": (f"half {B} half {Y}", "a red sniper crosshair with a white lightning bolt in the middle"),
    "tg_gold": (G, "one golden lucky horseshoe, U shape"),
    "tg_int": (G, "a pink piggy bank with one gold coin dropping into its slot"),
    "tg_invest": (G, "a paper price tag on a string with a green downward arrow"),
    "tg_fast": (G, "a winged sand hourglass rushing forward"),
    "tg_garden": (G, "a golden tree in a garden with gold coins growing as fruit"),
    "tg_pity": (N, "an open mystical eye inside a glass crystal ball"),
    "tg_coin": (N, "a green lucky coin stamped with a four leaf clover"),
    "tg_jump": (N, "two white dice tumbling with a burst of light, showing sixes"),
    "tg_recycle": (N, "the recycling symbol, three thick green arrows forming a triangle"),
    "tg_miracle": (N, "a glowing magic wand casting a big shining star"),
    "tg_dur": (P, "a lit candle melting very slowly beside a spotted white egg"),
    "tg_pow": (P, "a red and white megaphone shouting with flames around its mouth"),
    "tg_relay": (P, "one hand holding a relay race baton, red and white striped tube"),
    "tg_clap": (P, "two cartoon white gloves clapping together"),
    "tg_bless": (P, "a white angel wing pair around a golden halo"),
    "tg_L01": (f"half {G} half {N}", "a tall stack of gold coins growing higher with an upward curved arrow"),
    "tg_L12": (f"half {N} half {P}", "a green metronome with a swinging pendulum and music notes"),
    "tg_L20": (f"half {P} half {G}", "a striped paper party popper cone shooting colorful confetti"),
    "ev_f1": (F, "a red heart burning with flames"),
    "ev_f2": (F, "two long curved ivory animal tusks crossed, wrapped in flames, no face"),
    "ev_f2b": (F, "a small pile of black coal lumps glowing red hot"),
    "ev_f3": (F, "a campfire with tall flames on logs"),
    "ev_fc": (F, "one faceted red gemstone crystal with a flame inside"),
    "ev_j1": (E, "a leather boot with small wings and speed lines"),
    "ev_j2": (E, "one big ball of crackling electricity with forked lightning bolts bursting out"),
    "ev_j2b": (E, "a running rabbit leg silhouette with three speed lines, dash symbol"),
    "ev_j3": (E, "a dense crowd of many small purple slime balls with eyes"),
    "ev_jc": (E, "one faceted yellow gemstone crystal with a lightning bolt inside"),
    "ev_v1": (W, "a brass water cannon nozzle blasting a strong water jet"),
    "ev_v2": (W, "one huge curling ocean wave with white foam"),
    "ev_v2b": (W, "a deep round whirlpool vortex of water seen from above"),
    "ev_v3": (W, "flowing water streams wrapping around an iron shackle chain"),
    "ev_vc": (W, "one faceted blue gemstone crystal with water bubbles inside"),
    "ev_L01": (f"half {W} half {F}", "a brass kettle bursting with a big white cloud of steam"),
    "ev_L12": (f"half {W} half {E}", "a dark storm cloud tornado with rain and lightning"),
    "ev_L20": (f"half {F} half {W}", "a red hot iron horseshoe plunged into a water bucket with white steam"),
}
COST = {"pk_god", "pk_focus", "pk_out", "tg_garden", "tg_miracle", "tg_relay", "tg_bless", "ev_fc", "ev_jc", "ev_vc"}
LINK = {k for k in ICONS if "_L" in k}
NEG = "text, letters, numbers, watermark, pokemon, character, person, photo, 3d render, busy details, many small objects, frame, border, blurry"
FRAMES = {
    "normal": "a thick round ring frame made of polished bronze metal",
    "cost": "a thick round ring frame made of dark iron with glowing crimson red cracks",
    "link": "a round ring frame made of thick interlocked golden chain links",
}


def art(out, seed, ids):
    for k in ids or ICONS:
        color, what = ICONS[k]
        if seed >= 30:  # NEWSTYLE: 햇살 무늬 없이 물건 하나가 크게 보이게
            p = (f"{what}, single fantasy mobile game item icon, chunky 3d-like hand painted object, thick readable shape, "
                 f"large in frame, soft light from upper left, plain solid {color} background")
        else:
            p = (f"game skill icon, {what}, one large bold subject filling the center, simple strong silhouette, high contrast, "
                 f"hand painted game art, crisp painterly shading, light from upper left, plain {color} radial gradient background")
        run(graph(p, seed, neg=NEG)).save(os.path.join(out, f"{k}_{seed}.png"))
        print(k, flush=True)


def frames(out):
    for name, what in FRAMES.items():
        for seed in (3, 4):
            p = (f"{what}, perfectly circular, centered, front view, empty flat grey center, hand painted game UI asset, "
                 f"crisp painterly shading, light from upper left, plain flat grey background")
            run(graph(p, seed, neg="text, numbers, perspective, tilted, gem, ornament spikes, blurry")).save(os.path.join(out, f"frame_{name}_{seed}.png"))
            print(name, seed, flush=True)


BAND = {"normal": (.70, .93), "cost": (.70, .99), "link": (.77, .975)}  # 원화에서 고리가 차지하는 반지름 비율
PICK = {"normal": 8, "cost": 3, "link": 4}
R_OUT, R_IN = 254, 208


def ring(path, band):
    """생성한 테두리 그림의 고리를 찾아, 정해진 굵기(R_IN~R_OUT)의 512px 고리로 폄"""
    im = np.asarray(Image.open(path).convert("RGB"))
    bg = np.median(np.concatenate([im[:20, :20].reshape(-1, 3), im[:20, -20:].reshape(-1, 3)]), axis=0)
    fg = (np.sqrt(((im - bg) ** 2).sum(-1)) > 40).astype(np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    cnt = max(cv2.findContours(fg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0], key=cv2.contourArea)
    (cx, cy), r = cv2.minEnclosingCircle(cnt)
    yy, xx = np.mgrid[0:512, 0:512].astype(np.float32) + .5
    d = np.hypot(xx - 256, yy - 256)
    ratio = band[0] + np.clip((d - R_IN) / (R_OUT - R_IN), 0, 1) * (band[1] - band[0])
    k = ratio * r / np.maximum(d, 1)
    return cv2.remap(im.astype(np.float32), (cx + (xx - 256) * k).astype(np.float32), (cy + (yy - 256) * k).astype(np.float32), cv2.INTER_CUBIC)


def disc(radius, size=512):
    yy, xx = np.mgrid[0:size, 0:size] + .5
    return np.clip(radius - np.hypot(xx - size / 2, yy - size / 2) + .5, 0, 1)[..., None]


def build(folder, picks):
    seeds = dict(p.split("=") for p in picks)
    fr = {n: ring(os.path.join(folder, f"frame_{n}_{PICK[n]}.png"), BAND[n]) for n in FRAMES}
    for k in ICONS:
        kind = "link" if k in LINK else "cost" if k in COST else "normal"
        a = Image.open(os.path.join(folder, f"{k}_{seeds.get(k, 21)}.png")).convert("RGB")
        inner = np.asarray(a.crop((80, 80, 944, 944)).resize((512, 512), Image.LANCZOS)).astype(np.float32)
        hole = disc(R_IN)
        rgb = inner * hole + fr[kind] * (1 - hole)
        alpha = disc(R_OUT)
        if kind == "cost":  # 대가형: 안쪽 가장자리에 붉은 기운
            yy, xx = np.mgrid[0:512, 0:512] + .5
            glow = np.clip((np.hypot(xx - 256, yy - 256) - 165) / 45, 0, 1)[..., None] * hole * .65
            rgb = rgb * (1 - glow) + np.array((235, 30, 40)) * glow
        out = Image.fromarray(np.dstack([rgb, alpha * 255]).clip(0, 255).astype(np.uint8), "RGBA")
        out.resize((256, 256), Image.LANCZOS).quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG).save(os.path.join(ROOT, "assets/icons", f"sk_{k}.png"), optimize=True)
    print("built", len(ICONS))


if __name__ == "__main__":
    cmd, folder = sys.argv[1], sys.argv[2]
    os.makedirs(folder, exist_ok=True)
    if cmd == "frames":
        frames(folder)
    elif cmd == "art":
        art(folder, int(sys.argv[3]) if len(sys.argv) > 3 else 21, sys.argv[4:])
    else:
        build(folder, sys.argv[3:])
