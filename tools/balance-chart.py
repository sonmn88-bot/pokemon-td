# tools/balance-table.json → 폰에서 읽히는 막대 그림 (python3 tools/balance-chart.py [출력.png])
import json, sys, os
from PIL import Image, ImageDraw, ImageFont
d = json.load(open(os.path.join(os.path.dirname(__file__), 'balance-table.json'))); R = d['rows']; key = d.get('key', 'ratio')
FONT = os.environ.get('FONT', '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'); F = lambda s: ImageFont.truetype(FONT, s)
W, H = 900, 1460; im = Image.new('RGB', (W, H), (250, 248, 242)); g = ImageDraw.Draw(im)
g.text((40, 28), '포켓몬TD 웨이브별 화력 비율', fill=(30, 30, 30), font=F(38))
g.text((40, 82), '필요한 화력 ÷ ' + ('봇이 실제로 갖춘 화력' if key == 'ratioBot' else '번 돈으로 살 수 있는 화력'), fill=(70, 70, 70), font=F(24))
g.text((40, 114), f"{d.get('HARD', 1.0)} 넘으면 막힘 후보 · {d.get('EASY', 0.6)} 아래가 이어지면 시시함 후보", fill=(90, 90, 90), font=F(22))
x0, x1, y0, row, mx = 150, 800, 190, 40, 3.0
X = lambda v: x0 + (x1 - x0) * min(v, mx) / mx
rows = [r for r in R if r.get(key) is not None and not (key == 'ratioBot' and r['w'] == 1)]
g.text((812, y0 - 32), '남은 적', fill=(110, 110, 110), font=F(18))
for v, lab in [(d.get('EASY', 0.6), str(d.get('EASY', 0.6))), (d.get('HARD', 1.0), str(d.get('HARD', 1.0))), (2.0, '2.0'), (3.0, '3+')]:
    hl = v in (d.get('EASY', 0.6), d.get('HARD', 1.0))
    g.line((X(v), y0 - 6, X(v), y0 + row * len(rows) + 4), fill=((60, 140, 90) if v == d.get('EASY', 0.6) else (200, 70, 60)) if hl else (200, 195, 185), width=2 if hl else 1)
    g.text((X(v) - 14, y0 + row * len(rows) + 10), lab, fill=(90, 90, 90), font=F(20))
for i, r in enumerate(rows):
    y = y0 + i * row; v = r[key]; boss = r['sec'] <= 30
    col = (232, 160, 60) if boss else (205, 70, 60) if r.get('tag') == '막힘' else (70, 150, 100) if r.get('tag') == '시시' else (95, 130, 175)
    g.text((40, y + 4), f"{r['w']}웨이브", fill=(40, 40, 40), font=F(22)); g.rectangle((x0, y + 6, X(v), y + row - 8), fill=col)
    g.text((min(X(v), x1 - 56) + 8, y + 5), f"{v:.2f}", fill=(40, 40, 40), font=F(20)); g.text((830, y + 5), str(r.get('botField', '')), fill=(110, 110, 110), font=F(20))
y = y0 + row * len(rows) + 52
for col, t in [((205, 70, 60), '막힘 후보'), ((232, 160, 60), '보스 웨이브 (30초, 못 잡아도 1마리로 남음)'), ((70, 150, 100), '시시함 후보'), ((95, 130, 175), '보통')]:
    g.rectangle((40, y + 4, 64, y + 28), fill=col); g.text((74, y), t, fill=(40, 40, 40), font=F(22)); y += 36
for t in d.get('notes', []):
    g.text((40, y + 6), t, fill=(90, 90, 90), font=F(20)); y += 30
im.crop((0, 0, W, min(H, y + 30))).save(sys.argv[1] if len(sys.argv) > 1 else 'balance-ratio.png')
