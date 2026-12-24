"""고른 시안(seed 505)으로 첫 화면 완성본 만들기. 설치돼 있는 ComfyUI.
  <ComfyUI .venv python> tools/title_final.py enrich <원본폴더> [시드]   꽃·덤불·나무를 더한 판(1536x768)
  <ComfyUI .venv python> tools/title_final.py port <원본폴더> [시드]     같은 장면을 위아래로 넓힌 세로판
  <ComfyUI .venv python> tools/title_final.py export <원본폴더>          webp 2장 + 비교 한 장"""
import os, sys
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from title_art import NEG, PROMPT
from upscale_art import graph, run
from upscale_sprites import ROOT, upload

PICK = 505
STYLE = "bright clean hand painted game art, crisp painterly shading, soft sunlight from upper left, medium saturation, scenery only"
RICH = ("title screen background art of a fantasy adventure mobile game, very lush blooming green countryside, "
        "big leafy round trees and thick flowering bushes framing the left and right sides, drifts of small orange, pink, white and yellow wildflowers "
        "across the meadow, tall grass, open flat grass clearing in the middle, light sandy dirt path, " + STYLE)


def masked(init, mask, prompt, seed, denoise, neg=NEG):
    """mask(0~1) 만큼만 다시 그림(Differential Diffusion). 0인 곳은 원래 픽셀 유지 → 한 장면으로 이어짐."""
    g = graph(prompt, seed, denoise, init, neg=neg)
    m = Image.fromarray((mask * 255).astype(np.uint8)).convert("RGB")
    g["30"] = {"class_type": "LoadImage", "inputs": {"image": upload(m)}}
    g["31"] = {"class_type": "ImageToMask", "inputs": {"image": ["30", 0], "channel": "red"}}
    g["32"] = {"class_type": "SetLatentNoiseMask", "inputs": {"samples": ["6", 0], "mask": ["31", 0]}}
    g["33"] = {"class_type": "DifferentialDiffusion", "inputs": {"model": ["1", 0]}}
    g["7"]["inputs"].update(latent_image=["32", 0], model=["33", 0])
    out = np.asarray(run(g)).astype(np.float32)
    keep = np.clip(mask / .2, 0, 1)[..., None]
    return Image.fromarray((out * keep + np.asarray(init).astype(np.float32) * (1 - keep)).clip(0, 255).astype(np.uint8))


def blobs(im, mask, rng, cx, cy, rx, ry, colors, r, n):
    """밑그림: 타원 안에 작은 색 점을 뿌리고, 그 자리를 다시 그릴 곳으로 표시."""
    for _ in range(n):
        a, d = rng.uniform(0, 6.283), np.sqrt(rng.uniform(0, 1))
        p = (int(cx + np.cos(a) * d * rx), int(cy + np.sin(a) * d * ry))
        s = int(rng.uniform(.5, 1.3) * r)
        cv2.circle(im, p, s, colors[rng.integers(len(colors))], -1, cv2.LINE_AA)
        cv2.circle(mask, p, s + 18, 1.0, -1)


def enrich(out, seed=21):
    base = np.asarray(Image.open(os.path.join(out, f"title_seed{PICK}.png")).convert("RGB")).copy()
    h, w = base.shape[:2]
    leaf = np.zeros((h, w), np.uint8)
    leaf[0:130, 1455:] = 255
    base = cv2.inpaint(base, leaf, 9, cv2.INPAINT_NS)
    im, rng = base.copy(), np.random.default_rng(seed)
    mask = np.zeros((h, w), np.float32)
    # 초원 전체는 약하게(꽃이 피어날 정도), 하늘·탑은 그대로
    mask[520:] = .55
    mask[640:, 540:1000] = .3
    mask[0:140, 1440:] = .8
    leaves = [(52, 112, 58), (78, 142, 62), (112, 170, 70), (40, 92, 54)]
    flowers = [(244, 148, 62), (240, 132, 176), (250, 244, 232), (250, 214, 80)]
    blobs(im, mask, rng, 70, 420, 130, 110, leaves, 30, 90)      # 왼쪽 나무
    blobs(im, mask, rng, 250, 490, 90, 45, leaves, 18, 50)
    blobs(im, mask, rng, 1480, 440, 90, 100, leaves, 28, 60)     # 오른쪽 나무
    blobs(im, mask, rng, 110, 640, 190, 70, leaves, 24, 90)      # 앞 덤불
    blobs(im, mask, rng, 1430, 640, 150, 80, leaves, 24, 70)
    for cx, cy, rx, ry, n, r in ((150, 660, 190, 75, 70, 7), (330, 575, 170, 35, 60, 4), (1210, 590, 230, 45, 80, 5),
                                 (1340, 700, 200, 55, 60, 8), (520, 540, 130, 16, 30, 3), (980, 545, 130, 18, 30, 3)):
        blobs(im, mask, rng, cx, cy, rx, ry, flowers, r, n)
    mask = cv2.GaussianBlur(mask, (0, 0), 12)
    mask[0:150, 1440:] = np.maximum(mask[0:150, 1440:], .9 * cv2.GaussianBlur(leaf, (0, 0), 6)[0:150, 1440:] / 255)
    res = masked(Image.fromarray(im), mask, RICH, seed, .72)
    path = os.path.join(out, f"rich_{seed}.png")
    res.save(path)
    print(path)


def leafy(out, seed=51, src=23):
    """양옆 나무가 납작한 덩어리로 보이지 않게 그 부분만 잎 결·명암을 살려 다시 그림 → rich.png"""
    im = Image.open(os.path.join(out, f"rich_{src}.png")).convert("RGB")
    mask = np.zeros((768, 1536), np.float32)
    cv2.ellipse(mask, (80, 440), (260, 210), 0, 0, 360, 1.0, -1)
    cv2.ellipse(mask, (1490, 450), (180, 180), 0, 0, 360, 1.0, -1)
    mask = cv2.GaussianBlur(mask, (0, 0), 20)
    # 납작한 면에 잎 덩이 명암을 먼저 찍어 둠(왼쪽 위 빛)
    a, rng = np.asarray(im).copy(), np.random.default_rng(seed)
    for cx, cy, rx, ry in ((110, 420, 150, 125), (1470, 430, 100, 100)):
        for _ in range(int(rx * ry / 55)):
            t, d = rng.uniform(0, 6.283), np.sqrt(rng.uniform(0, 1))
            dx, dy = np.cos(t) * d, np.sin(t) * d
            x, y = int(cx + dx * rx), int(cy + dy * ry)
            lit = -(dx + dy) * .6 + rng.uniform(-.5, .5)
            c = (150, 190, 82) if lit > .35 else (38, 90, 70) if lit < -.3 else (80, 138, 66)
            cv2.ellipse(a, (x, y), (int(rng.uniform(7, 16)), int(rng.uniform(4, 9))), rng.uniform(-50, 50), 0, 360, c, -1, cv2.LINE_AA)
    im = Image.fromarray(a)
    prompt = ("lush leafy broadleaf trees with many distinct leaf clusters, sunlit yellow green highlights, deep teal shadows, "
              "visible branches, flowering bushes and wildflowers below, " + STYLE)
    masked(im, mask, prompt, seed, .62, neg=NEG.replace("big tree in center", "flat shapes, solid color blobs")).save(os.path.join(out, "rich.png"))


def port(out, seed=31):
    """가로 완성판의 가운데(길·탑)를 그대로 두고 하늘과 앞 풀밭만 이어 그림. 864x1536."""
    src = Image.open(os.path.join(out, "rich.png")).convert("RGB")
    W, H = 864, 1536
    x0, x1 = 360, 1320                          # 길(≈0.48)과 탑(≈0.73)이 함께 들어오는 폭
    k = W / (x1 - x0)
    mid = np.asarray(src.crop((x0, 0, x1, 768)).resize((W, round(768 * k)), Image.LANCZOS))
    mh = mid.shape[0]
    top = int(H * .56 - 470 * k)                # 지평선(원본 y≈470)이 화면 56% 높이
    im = np.zeros((H, W, 3), np.uint8)
    sky = cv2.GaussianBlur(mid[:24].mean(0, keepdims=True).astype(np.float32), (0, 0), sigmaX=60, sigmaY=1)
    ramp = np.linspace(.82, 1, top)[:, None, None]
    im[:top] = (sky * ramp).clip(0, 255).astype(np.uint8)
    im[top:top + mh] = mid
    rest = H - top - mh
    im[top + mh:] = cv2.GaussianBlur(np.flipud(mid[-rest:]).copy(), (0, 0), 5)
    mask = np.zeros((H, W), np.float32)
    mask[:top + 40] = 1
    mask[top + mh - 90:] = 1
    mask = cv2.GaussianBlur(mask, (0, 0), 24)
    rng = np.random.default_rng(seed)
    # 위: 가장자리 구름만, 가운데 로고 자리는 빈 하늘
    for cx, cy, rx, ry in ((60, 330, 150, 90), (820, 210, 130, 80)):
        for _ in range(45):
            cv2.circle(im, (int(cx + rng.uniform(-rx, rx) * .8), int(cy + rng.uniform(-ry, ry) * .6)), int(rng.uniform(18, 46)), (238, 242, 250), -1, cv2.LINE_AA)
    dummy = np.zeros((H, W), np.float32)
    for cx in (40, W - 40):                     # 아래 모서리 덤불·꽃
        blobs(im, dummy, rng, cx, H - 90, 170, 130, [(52, 112, 58), (78, 142, 62), (40, 92, 54)], 26, 80)
        blobs(im, dummy, rng, cx, H - 110, 160, 90, [(244, 148, 62), (240, 132, 176), (250, 244, 232)], 8, 40)
    prompt = ("tall vertical title screen background, vast clear blue sky with a few soft cumulus clouds near the edges, empty open sky in the middle, "
              "sunlit flower meadow with a light sandy dirt path in the foreground, leafy bushes, grass blades and wildflowers in the bottom corners, " + STYLE)
    res = masked(Image.fromarray(im), mask.clip(0, 1), prompt, seed, .82, neg=NEG + ", tower, castle, mountains, horizon line in sky")
    path = os.path.join(out, f"port_{seed}.png")
    res.save(path)
    print(path)


def frame(out, seed=61, src=33):
    """세로판 양옆에도 나무를 둘러 가로판과 같은 테두리를 만들고, 하늘 잡티를 지움 → port.png"""
    a = np.asarray(Image.open(os.path.join(out, f"port_{src}.png")).convert("RGB")).copy()
    # 윗하늘: 작은 흰 점 제거(큰 구름은 그대로) + 짙은 남색을 조금 밝게
    soft = np.clip((600 - np.arange(1536)) / 250, 0, 1)[:, None, None]     # 아래로 갈수록 서서히(경계선 안 생기게)
    a = (cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8)) * soft + a * (1 - soft)).astype(np.uint8)
    lift = np.clip(1 - np.arange(1536) / 520, 0, 1)[:, None, None] * np.array((14, 26, 24))
    a = (a + lift).clip(0, 255).astype(np.uint8)
    rng = np.random.default_rng(seed)
    mask = np.zeros((1536, 864), np.float32)
    for cx, cy, rx, ry in ((0, 850, 130, 190), (864, 880, 85, 130)):
        cv2.ellipse(mask, (cx, cy), (rx + 55, ry + 60), 0, 0, 360, 1.0, -1)
        cv2.line(a, (cx, cy), (cx + (22 if cx == 0 else -22), cy + ry + 70), (60, 66, 46), 14, cv2.LINE_AA)
        for _ in range(int(rx * ry / 45)):
            t, d = rng.uniform(0, 6.283), np.sqrt(rng.uniform(0, 1))
            dx, dy = np.cos(t) * d, np.sin(t) * d
            lit = -(dx + dy) * .6 + rng.uniform(-.5, .5)
            c = (150, 190, 82) if lit > .35 else (38, 90, 70) if lit < -.3 else (80, 138, 66)
            cv2.ellipse(a, (int(cx + dx * rx), int(cy + dy * ry)), (int(rng.uniform(7, 16)), int(rng.uniform(4, 9))), rng.uniform(-50, 50), 0, 360, c, -1, cv2.LINE_AA)
    mask = cv2.GaussianBlur(mask, (0, 0), 20)
    prompt = ("lush leafy broadleaf trees with many distinct leaf clusters, sunlit yellow green highlights, deep teal shadows, "
              "visible branches, flowering bushes and wildflowers below, " + STYLE)
    masked(Image.fromarray(a), mask, prompt, seed, .62, neg=NEG.replace("big tree in center", "flat shapes, solid color blobs")).save(os.path.join(out, "port.png"))


def hires(im, size, seed, denoise=.3):
    big = im.resize(size, Image.LANCZOS)
    g = graph(PROMPT.split(", (")[0] + ", flower meadow, leafy trees, " + STYLE, seed, denoise, big)
    g["8"] = {"class_type": "VAEDecodeTiled", "inputs": {"samples": ["7", 0], "vae": ["1", 2], "tile_size": 768, "overlap": 96, "temporal_size": 64, "temporal_overlap": 8}}
    g["6"] = {"class_type": "VAEEncodeTiled", "inputs": {"pixels": ["20", 0], "vae": ["1", 2], "tile_size": 768, "overlap": 96, "temporal_size": 64, "temporal_overlap": 8}}
    return run(g)


def webp(im, path, limit=400_000):
    for q in range(84, 40, -2):
        im.save(path, "WEBP", quality=q, method=6)
        if os.path.getsize(path) <= limit:
            break
    print(path, q, os.path.getsize(path))


def export(out):
    dst = os.path.join(ROOT, "assets", "title")
    land = hires(Image.open(os.path.join(out, "rich.png")), (2560, 1280), 41)
    land.save(os.path.join(out, "bg-land.png"))
    webp(land, os.path.join(dst, "bg-land.webp"))
    p = hires(Image.open(os.path.join(out, "port.png")), (1088, 1920), 41, .25).crop((4, 0, 1084, 1920))
    p.save(os.path.join(out, "bg-port.png"))
    webp(p, os.path.join(dst, "bg-port.webp"))
    # 비교: 왼쪽 원래 1번, 오른쪽 풍성하게
    s = Image.new("RGB", (12 + 1212 * 2, 624), (24, 28, 32))
    d = ImageDraw.Draw(s)
    font = ImageFont.truetype("malgunbd.ttf", 40)
    for i, (im, name) in enumerate(((Image.open(os.path.join(out, f"title_seed{PICK}.png")), "원래 1번"), (land, "풍성하게"))):
        x = 12 + i * 1212
        s.paste(im.convert("RGB").resize((1200, 600), Image.LANCZOS), (x, 12))
        d.rounded_rectangle((x + 10, 22, x + 210, 82), 14, fill=(20, 24, 28))
        d.text((x + 110, 52), name, font=font, fill="white", anchor="mm")
    s.save(os.path.join(dst, "preview", "rich_compare.jpg"), quality=90)


if __name__ == "__main__":
    mode, out, rest = sys.argv[1], sys.argv[2], [int(a) for a in sys.argv[3:]]
    {"enrich": enrich, "leafy": leafy, "port": port, "frame": frame, "export": export}[mode](out, *rest)
