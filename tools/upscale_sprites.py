"""포켓몬 그림 화질 올리기: 원본 모양 그대로 512px(보스 768px) + 부드러운 가장자리.
설치돼 있는 ComfyUI(127.0.0.1:8188)의 SDXL 로 낮은 강도 img2img. 윤곽(투명도)은 원본에서 가져와 매끈하게 함.
  <ComfyUI .venv python> tools/upscale_sprites.py test <출력.png> | all | gmax"""
import io, json, os, subprocess, sys, time, urllib.parse, urllib.request, uuid
import cv2
import numpy as np
from PIL import Image

API = "http://127.0.0.1:8188"
CKPT = "DreamShaperXL1.0Alpha2_fixedVae_half_00001_.safetensors"
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
DENOISE, SEED, BG = 0.28, 7, 128


def upload(im):
    buf = io.BytesIO(); im.save(buf, "PNG")
    b = uuid.uuid4().hex
    body = (f'--{b}\r\nContent-Disposition: form-data; name="image"; filename="pk_{b}.png"\r\nContent-Type: image/png\r\n\r\n'.encode()
            + buf.getvalue() + f"\r\n--{b}--\r\n".encode())
    req = urllib.request.Request(API + "/upload/image", body, {"Content-Type": f"multipart/form-data; boundary={b}"})
    return json.load(urllib.request.urlopen(req))["name"]


def img2img(im, name, denoise, seed):
    g = {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": CKPT}},
        "4": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["1", 1], "text": f"official pokemon artwork of {name}, clean smooth cel shading, crisp thin lineart, smooth color gradients, sharp eyes, high resolution, plain flat grey background"}},
        "5": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["1", 1], "text": "blurry, jpeg artifacts, pixelated, jagged edges, noise, grain, photo, 3d render, fur detail, extra eyes, extra limbs, text, watermark"}},
        "20": {"class_type": "LoadImage", "inputs": {"image": upload(im)}},
        "6": {"class_type": "VAEEncode", "inputs": {"pixels": ["20", 0], "vae": ["1", 2]}},
        "7": {"class_type": "KSampler", "inputs": {"model": ["1", 0], "positive": ["4", 0], "negative": ["5", 0], "latent_image": ["6", 0],
              "seed": seed, "steps": 30, "cfg": 5.0, "sampler_name": "dpmpp_2m", "scheduler": "karras", "denoise": denoise}},
        "8": {"class_type": "VAEDecode", "inputs": {"samples": ["7", 0], "vae": ["1", 2]}},
        "9": {"class_type": "SaveImage", "inputs": {"images": ["8", 0], "filename_prefix": "pk"}},
    }
    req = urllib.request.Request(API + "/prompt", json.dumps({"prompt": g}).encode(), {"Content-Type": "application/json"})
    pid = json.load(urllib.request.urlopen(req))["prompt_id"]
    while True:
        h = json.load(urllib.request.urlopen(f"{API}/history/{pid}"))
        if pid in h:
            st = h[pid]["status"]
            if st["status_str"] != "success":
                raise RuntimeError(json.dumps(st)[-1500:])
            out = h[pid]["outputs"]["9"]["images"][0]
            break
        time.sleep(.5)
    q = urllib.parse.urlencode({k: out[k] for k in ("filename", "subfolder", "type")})
    with urllib.request.urlopen(f"{API}/view?{q}") as r:
        return Image.open(io.BytesIO(r.read())).convert("RGB")


def original(rel):
    """항상 git 에 있는 처음 그림에서 시작(다시 돌려도 겹쳐 뭉개지지 않게)"""
    data = subprocess.check_output(["git", "-C", ROOT, "show", f"origin/main:{rel}"])
    return Image.open(io.BytesIO(data)).convert("RGBA")


def enhance(src, name, size, denoise=DENOISE, seed=SEED):
    W = 1024
    big = src.resize((W, W), Image.LANCZOS)
    rgba = np.asarray(src).astype(np.float32)
    a0 = rgba[..., 3] / 255
    # 윤곽: 원본 투명도를 크게 키워 매끈하게 한 뒤 얇은 반투명 띠만 남김
    a = cv2.resize(a0, (W, W), interpolation=cv2.INTER_CUBIC)
    a = cv2.GaussianBlur(a, (0, 0), W / src.width * .6)
    a = np.clip((a - .5) * 3.2 + .5, 0, 1)
    # 배경색이 가장자리에 섞이지 않게: 색은 안쪽 색을 바깥으로 번지게 한 뒤 회색 위에 올림
    rgb = np.asarray(big.convert("RGB")).copy()
    al_big = np.asarray(big)[..., 3].astype(np.float32) / 255
    rgb = cv2.inpaint(rgb, (al_big < .9).astype(np.uint8), 3, cv2.INPAINT_TELEA)
    flat = rgb * a[..., None] + BG * (1 - a[..., None])
    gen = np.asarray(img2img(Image.fromarray(flat.astype(np.uint8)), name, denoise, seed).resize((W, W), Image.LANCZOS)).copy()
    # 색 밀림 보정: 안쪽 평균색을 원본에 맞춤
    inside = a > .95
    gen = gen.astype(np.float32) + (rgb[inside].mean(axis=0) - gen[inside].mean(axis=0))
    gen = cv2.inpaint(gen.clip(0, 255).astype(np.uint8), (a < .8).astype(np.uint8), 3, cv2.INPAINT_TELEA)
    out = np.dstack([gen, (a * 255).round().astype(np.uint8)])
    premul = out.astype(np.float32) / 255
    premul[..., :3] *= premul[..., 3:]
    small = cv2.resize(premul, (size, size), interpolation=cv2.INTER_AREA)
    al = small[..., 3:]
    col = np.where(al > 1e-3, small[..., :3] / np.maximum(al, 1e-3), 0)
    return Image.fromarray((np.dstack([col, al]).clip(0, 1) * 255).round().astype(np.uint8), "RGBA")


def gmax():
    """거다이맥스 피카츄: 갈색으로 죽은 그늘과 어두운 볼 색을 다른 영웅 색으로 옮긴 뒤 다시 뽑음"""
    src = original("assets/heroes/gmax_pikachu.png")
    a = np.asarray(src).astype(np.float32)
    rgb = a[..., :3].copy()
    for ref, to, r0, r1 in (((117, 91, 47), (224, 178, 58), 28, 55), ((118, 36, 40), (214, 66, 50), 20, 40)):
        w = np.clip((r1 - np.sqrt(((a[..., :3] - ref) ** 2).sum(-1))) / (r1 - r0), 0, 1)[..., None]
        rgb += (np.array(to) - ref) * w
    pre = Image.fromarray(np.dstack([rgb.clip(0, 255), a[..., 3]]).astype(np.uint8), "RGBA")
    enhance(pre, "gigantamax pikachu, bright yellow fur, red cheeks", 512, .32).save(os.path.join(ROOT, "assets/heroes/gmax_pikachu.png"), optimize=True)


def jobs():
    """(경로, 이름, 크기)"""
    bosses = {"lugia", "hooh", "raikou", "entei", "suicune", "tyranitar", "ursaring"}
    out = []
    for d in ("towers", "enemies", "heroes"):
        for f in sorted(os.listdir(os.path.join(ROOT, "assets", d))):
            if not f.endswith(".png") or f == "gmax_pikachu.png":
                continue
            n = f[:-4]
            name = n.replace("mega_", "mega ").replace("awakened_", "awakened ").replace("_", " ")
            out.append((f"assets/{d}/{f}", name, 768 if d == "enemies" and n in bosses else 512))
    return out


if __name__ == "__main__":
    if sys.argv[1] == "gmax":
        gmax()
    elif sys.argv[1] == "test":
        out = sys.argv[2]
        rows = []
        for rel in ("assets/towers/pikachu.png", "assets/towers/charizard.png", "assets/towers/gengar.png", "assets/enemies/sentret.png"):
            if not os.path.exists(os.path.join(ROOT, rel)):
                rel = "assets/heroes/pikachu.png"
            src = original(rel)
            rows.append([src.resize((512, 512), Image.BILINEAR)] + [enhance(src, os.path.basename(rel)[:-4], 512, d) for d in (.2, .3, .4)])
        sheet = Image.new("RGB", (512 * 4 + 30, 512 * len(rows) + 30), (90, 120, 90))
        for j, row in enumerate(rows):
            for i, im in enumerate(row):
                sheet.paste(im, (i * 522, j * 522), im)
        sheet.save(out)
    else:
        todo = jobs()
        for i, (rel, name, size) in enumerate(todo):
            path = os.path.join(ROOT, rel)
            if Image.open(path).width >= size:
                continue
            enhance(original(rel), name, size).save(path, optimize=True)
            print(f"{i + 1}/{len(todo)} {rel}", flush=True)
        print("done")
