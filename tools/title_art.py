"""첫 화면 풍경(포켓몬·사람·글자 없음): 색면 밑그림 → img2img 한 번에 한 장면. 설치돼 있는 ComfyUI.
  <ComfyUI .venv python> tools/title_art.py draft <원본폴더> <시드...>   시안(1536x768)
  <ComfyUI .venv python> tools/title_art.py sheet <원본폴더> <시드...>   번호 붙인 비교 한 장"""
import os, sys
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from upscale_art import graph, run
from upscale_sprites import ROOT

W, H, DENOISE = 1536, 768, 0.68
PROMPT = ("title screen background art of a fantasy adventure mobile game, lush green countryside, "
          "vast clear blue sky, big soft fluffy cumulus clouds at the left and right sides, "
          "misty distant teal hills and forests, (one small distant stone castle tower with a pointed blue roof standing on a far hill, tiny in the distance:1.35), "
          "wide flat sunlit grass clearing in the foreground, (a light sandy dirt path winding from the foreground clearing into the distant hills:1.5), "
          "dark green grass blades, leafy bushes and small orange and pink flowers in the bottom left and bottom right corners, "
          "low eye level view, atmospheric perspective, bright clean hand painted game art, crisp painterly shading, "
          "soft sunlight from upper left, medium saturation, scenery only")
NEG = ("people, person, character, animal, creature, pokemon, text, letters, logo, watermark, frame, border, ui, "
       "photo, realistic, 3d render, glossy plastic, blurry, muddy, heavy brush strokes, watercolor bleed, "
       "outlines, lineart, top down view, isometric, big castle, house, fence, big tree in center")


def layout():
    """구도만 잡는 색면: 위 55% 하늘, 먼 언덕과 작은 탑, 아래 초원·빈터·길, 양 모서리 진초록."""
    im = np.zeros((H, W, 3), np.float32)
    hz = int(H * .56)
    top, low = np.array((74, 150, 226), np.float32), np.array((196, 228, 244), np.float32)
    im[:hz] = top + (low - top) * np.linspace(0, 1, hz)[:, None, None]
    im[hz:] = (116, 178, 72)
    p = lambda pts: np.array([(int(x * W), int(y * H)) for x, y in pts])
    for cx, cy, r in ((.09, .34, .10), (.17, .40, .07), (.86, .26, .11), (.93, .38, .08), (.76, .42, .05)):
        cv2.circle(im, (int(cx * W), int(cy * H)), int(r * W * .7), (240, 245, 250), -1, cv2.LINE_AA)
    cv2.fillPoly(im, [p([(0, .53), (.14, .47), (.3, .55), (.44, .52), (.6, .56), (.74, .49), (.88, .54), (1, .48), (1, .64), (0, .64)])], (130, 178, 184), cv2.LINE_AA)
    cv2.rectangle(im, (int(.722 * W), int(.40 * H)), (int(.748 * W), int(.52 * H)), (150, 150, 152), -1)
    cv2.fillPoly(im, [p([(.716, .405), (.735, .33), (.754, .405)])], (58, 92, 150), cv2.LINE_AA)
    cv2.fillPoly(im, [p([(0, .61), (.2, .57), (.38, .63), (.62, .60), (.82, .64), (1, .58), (1, .72), (0, .72)])], (82, 142, 96), cv2.LINE_AA)
    cv2.fillPoly(im, [p([(0, .69), (.3, .66), (.6, .68), (1, .66), (1, 1), (0, 1)])], (128, 190, 70), cv2.LINE_AA)
    cv2.ellipse(im, (W // 2, int(H * .84)), (int(W * .30), int(H * .12)), 0, 0, 360, (166, 212, 86), -1, cv2.LINE_AA)
    cv2.fillPoly(im, [p([(.46, .86), (.50, .78), (.47, .72), (.55, .675), (.63, .645), (.64, .652), (.57, .685), (.51, .725), (.55, .78), (.55, .86)])], (214, 188, 134), cv2.LINE_AA)
    for side in (0, 1):
        f = lambda x: x if side == 0 else 1 - x
        cv2.fillPoly(im, [p([(f(0), .74), (f(.07), .77), (f(.13), .85), (f(.22), .92), (f(.27), 1), (f(0), 1)])], (40, 96, 52), cv2.LINE_AA)
        for x, y, c in ((.04, .86, (242, 140, 60)), (.10, .93, (238, 130, 170)), (.16, .96, (242, 140, 60)), (.02, .95, (238, 130, 170))):
            cv2.circle(im, (int(f(x) * W), int(y * H)), 11, c, -1, cv2.LINE_AA)
    im = cv2.GaussianBlur(im, (0, 0), 4)
    im += np.random.default_rng(1).normal(0, 9, (H // 4, W // 4, 1)).repeat(4, 0).repeat(4, 1)  # 질감 씨앗
    return Image.fromarray(im.clip(0, 255).astype(np.uint8))


def draft(out, seed):
    im = run(graph(PROMPT, seed, DENOISE, layout(), neg=NEG))
    path = os.path.join(out, f"title_seed{seed}.png")
    im.save(path)
    print(path, flush=True)


def sheet(out, seeds):
    tw, th, pad = 800, 400, 12
    s = Image.new("RGB", (pad + (tw + pad) * len(seeds), th + 2 * pad), (24, 28, 32))
    d = ImageDraw.Draw(s)
    font = ImageFont.truetype("arialbd.ttf", 56)
    for i, seed in enumerate(seeds):
        x = pad + i * (tw + pad)
        s.paste(Image.open(os.path.join(out, f"title_seed{seed}.png")).resize((tw, th), Image.LANCZOS), (x, pad))
        d.ellipse((x + 10, pad + 10, x + 82, pad + 82), fill=(20, 24, 28))
        d.text((x + 46, pad + 46), str(i + 1), font=font, fill="white", anchor="mm")
    dst = os.path.join(ROOT, "assets", "title", "preview")
    os.makedirs(dst, exist_ok=True)
    s.save(os.path.join(dst, "candidates.jpg"), quality=90)


if __name__ == "__main__":
    mode, out, seeds = sys.argv[1], sys.argv[2], [int(a) for a in sys.argv[3:]]
    os.makedirs(out, exist_ok=True)
    if mode == "draft":
        for sd in seeds:
            draft(out, sd)
    else:
        sheet(out, seeds)
