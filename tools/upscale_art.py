"""바닥 무늬·맵 소품·게임 아이콘을 같은 회화풍으로 다시 뽑기(설치돼 있는 ComfyUI).
  <ComfyUI .venv python> tools/upscale_art.py textures|props|icons|appicons [출력폴더(시험)] [이름...]"""
import io, json, os, re, subprocess, sys, time, urllib.parse, urllib.request
import cv2
import numpy as np
from PIL import Image
from upscale_sprites import API, CKPT, ROOT, upload

PAINT = "clean bright hand painted game art, crisp painterly shading, soft light from upper left, medium saturation"
NEG = "photo, realistic, 3d render, glossy plastic, blurry, muddy, heavy brush strokes, watercolor bleed, text, numbers, watermark, frame"

TEXTURES = {  # 경로: 그림 설명 (게임이 거울 타일로 이어 붙이므로 고르게 깔린 무늬)
    "assets/terrain/grass_a.jpg": "short green meadow grass with tiny clover leaves",
    "assets/terrain/grass_b.jpg": "short green meadow grass with a few tiny wild flowers",
    "assets/terrain/cobble.jpg": "warm sandy brown pebble path, many small irregular rounded pebbles of different sizes set in soil, top view",
    "assets/terrain/rock.jpg": "brown grey volcanic rock ground, flat fitted boulders",
    "assets/terrain/slate.jpg": "large irregular blue grey slate flagstones, uneven natural shapes, thin dark cracks",
    "assets/textures/lava_01.jpg": "dark cooled basalt crust with glowing orange lava cracks",
    "assets/textures/lava_02.jpg": "very dark charcoal basalt ground, subtle thin dim red cracks",
    "assets/textures/cave_bg.jpg": "very dark indigo blue cave floor, large smooth flat rock surface, almost uniform, two or three tiny teal crystals",
}


def run(g):
    req = urllib.request.Request(API + "/prompt", json.dumps({"prompt": g}).encode(), {"Content-Type": "application/json"})
    pid = json.load(urllib.request.urlopen(req))["prompt_id"]
    while True:
        h = json.load(urllib.request.urlopen(f"{API}/history/{pid}"))
        if pid in h:
            if h[pid]["status"]["status_str"] != "success":
                raise RuntimeError(json.dumps(h[pid]["status"])[-1500:])
            out = h[pid]["outputs"]["9"]["images"][0]
            break
        time.sleep(.5)
    q = urllib.parse.urlencode({k: out[k] for k in ("filename", "subfolder", "type")})
    with urllib.request.urlopen(f"{API}/view?{q}") as r:
        return Image.open(io.BytesIO(r.read())).convert("RGB")


def graph(prompt, seed, denoise=1.0, init=None, size=(1024, 1024), neg=NEG):
    g = {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": CKPT}},
        "4": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["1", 1], "text": prompt}},
        "5": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["1", 1], "text": neg}},
        "7": {"class_type": "KSampler", "inputs": {"model": ["1", 0], "positive": ["4", 0], "negative": ["5", 0], "latent_image": ["6", 0],
              "seed": seed, "steps": 30, "cfg": 5.5, "sampler_name": "dpmpp_2m", "scheduler": "karras", "denoise": denoise}},
        "8": {"class_type": "VAEDecode", "inputs": {"samples": ["7", 0], "vae": ["1", 2]}},
        "9": {"class_type": "SaveImage", "inputs": {"images": ["8", 0], "filename_prefix": "art"}},
    }
    if init is None:
        g["6"] = {"class_type": "EmptyLatentImage", "inputs": {"width": size[0], "height": size[1], "batch_size": 1}}
    else:
        g["20"] = {"class_type": "LoadImage", "inputs": {"image": upload(init)}}
        g["6"] = {"class_type": "VAEEncode", "inputs": {"pixels": ["20", 0], "vae": ["1", 2]}}
    return g


def original(rel):
    data = subprocess.check_output(["git", "-C", ROOT, "show", f"origin/main:{rel}"])
    return Image.open(io.BytesIO(data))


def texture(rel, seed=11):
    old = np.asarray(original(rel).convert("RGB")).astype(np.float32)
    p = f"seamless game ground texture seen straight from above, {TEXTURES[rel]}, evenly spread, flat lighting, {PAINT}"
    new = np.asarray(run(graph(p, seed, neg=NEG + ", horizon, sky, perspective, characters, objects in center, vignette"))).astype(np.float32)
    # 게임 화면 밝기 균형 유지: 평균색을 원본 쪽으로 절반만 당김
    new += (old.reshape(-1, 3).mean(0) - new.reshape(-1, 3).mean(0)) * (.5 if "terrain" in rel else .15)
    return Image.fromarray(new.clip(0, 255).astype(np.uint8))


def cutout(rel, prompt, scale_to, denoise, seed=5, src=None):
    """투명 배경 그림: 윤곽은 원본, 안쪽만 img2img."""
    src = src or original(rel).convert("RGBA")
    w, h = src.size
    k = scale_to(w, h)
    W, H = round(w * k), round(h * k)
    # 생성용 판: 여백을 두고 약 1024px 로 키움
    g = 896 / max(w, h)
    gw, gh = round(w * g), round(h * g)
    cw, ch = max(512, (gw + 127) // 64 * 64), max(512, (gh + 127) // 64 * 64)
    ox, oy = (cw - gw) // 2, (ch - gh) // 2
    big = np.asarray(src.resize((gw, gh), Image.LANCZOS))
    a = cv2.resize(np.asarray(src)[..., 3].astype(np.float32) / 255, (gw, gh), interpolation=cv2.INTER_CUBIC)
    a = cv2.GaussianBlur(a.clip(0, 1), (0, 0), max(.6, g * .4)).clip(0, 1)
    solid = (big[..., 3] > 200).astype(np.uint8)
    rgb = cv2.inpaint(big[..., :3].copy(), 1 - solid, 3, cv2.INPAINT_TELEA)
    flat = np.full((ch, cw, 3), 128, np.float32)
    flat[oy:oy + gh, ox:ox + gw] = rgb * a[..., None] + 128 * (1 - a[..., None])
    gen = np.asarray(run(graph(prompt, seed, denoise, Image.fromarray(flat.astype(np.uint8))))).astype(np.float32)[oy:oy + gh, ox:ox + gw]
    inside = a > .9
    if inside.any():
        gen += (rgb[inside].mean(0) - gen[inside].mean(0))
    gen = cv2.inpaint(gen.clip(0, 255).astype(np.uint8), (a < .7).astype(np.uint8), 3, cv2.INPAINT_TELEA)
    soft = np.clip((a - .5) / .4, 0, 1)[..., None]  # 반투명 그림자·빛 번짐은 원본 색 그대로
    gen = gen * soft + big[..., :3] * (1 - soft)
    pm = np.dstack([gen / 255 * a[..., None], a]).astype(np.float32)
    small = cv2.resize(pm, (W, H), interpolation=cv2.INTER_AREA if W < gw else cv2.INTER_CUBIC).clip(0, 1)
    al = small[..., 3:]
    col = np.where(al > 1e-3, small[..., :3] / np.maximum(al, 1e-3), 0)
    return Image.fromarray((np.dstack([col, al]).clip(0, 1) * 255).round().astype(np.uint8), "RGBA")


def prop(rel):
    n = re.sub(r"( [abc]|2)$", "", os.path.basename(rel)[:-4].replace("_", " "))
    return cutout(rel, f"single {n} game map prop, {PAINT}, detailed, plain grey background",
                  lambda w, h: min(max(256 / min(w, h), 2), 768 / max(w, h)), .55)


ICON_NAMES = {"capsuleBlue": "blue capsule toy ball", "capsules": "two purple capsule toy balls", "luckycoin": "green lucky coin with clover",
              "monster": "red reptile eye", "build": "stone pedestal with a green plus sign", "upgrade": "blue upward arrow",
              "disc": "shiny compact disc", "medal": "golden diamond shaped medal", "net": "catching net hoop with red bead"}


def no_badge(im):
    """capsules 아이콘에 박힌 숫자 10 배지를 지움: 뒤 캡슐의 반대쪽을 좌우 반사해 채움"""
    a = np.asarray(im).copy()
    yy, xx = np.mgrid[0:256, 0:256]
    hole = (xx - 208) ** 2 + (yy - 44) ** 2 <= 36 ** 2
    mirror = a[yy, np.clip(336 - xx, 0, 255)]  # 뒤 캡슐의 대칭축 x=168
    mirror[xx > 221] = 0
    a[hole] = mirror[hole]
    return Image.fromarray(a, "RGBA")


def icon(rel):
    n = os.path.basename(rel)[:-4]
    return cutout(rel, f"game item icon of {ICON_NAMES.get(n, n)}, {PAINT}, rich material detail, plain grey background",
                  lambda w, h: 256 / max(w, h), .6, src=no_badge(original(rel).convert("RGBA")) if n == "capsules" else None)


def appicons(dst_dir=ROOT):
    """홈 화면 아이콘 세 크기: 512 원본을 1024 로 다시 뽑아 줄임"""
    src = original("icon-512.png").convert("RGB").resize((1024, 1024), Image.LANCZOS)
    big = run(graph(f"app icon, yellow electric mouse inside a glowing golden ring on dark navy background, {PAINT}, crisp lines", 7, .3, src))
    for name, size in (("icon-512.png", 512), ("icon-192.png", 192), ("apple-touch-icon.png", 180)):
        big.resize((size, size), Image.LANCZOS).save(os.path.join(dst_dir, name), optimize=True)


def listing(kind):
    if kind == "textures":
        return list(TEXTURES)
    d = f"assets/{kind}"
    return [f"{d}/{f}" for f in sorted(os.listdir(os.path.join(ROOT, d))) if f.endswith(".png")]


if __name__ == "__main__":
    kind = sys.argv[1]
    if kind == "appicons":
        sys.exit(appicons())
    outdir = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] != "-" else None
    names = sys.argv[3:]
    fn = {"textures": texture, "props": prop, "icons": icon}[kind]
    for rel in listing(kind):
        stem = os.path.splitext(os.path.basename(rel))[0]
        if names and stem not in names:
            continue
        im = fn(rel)
        dst = os.path.join(outdir, os.path.basename(rel)) if outdir else os.path.join(ROOT, rel)
        if dst.endswith(".jpg"):
            im.save(dst, quality=88)
        else:
            im.save(dst, optimize=True)
        print(rel, im.size, flush=True)
    print("done")
