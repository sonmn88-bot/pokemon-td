"""ACE-Step v1 배경음: 생성(설치돼 있는 ComfyUI) → 마디 단위 반복 구간 → -16 LUFS mp3 → 옛/새 비교.
  <ComfyUI .venv python> tools/music_ace.py gen <원본폴더> <곡> <초> <시드...>
  <ComfyUI .venv python> tools/music_ace.py scan <원본폴더> <곡> <시드...>      후보 점수표
  <ComfyUI .venv python> tools/music_ace.py master <원본폴더> <곡> <시드>       assets/audio/v7 에 저장"""
import json, os, re, subprocess, sys, time, urllib.parse, urllib.request
import numpy as np
from scipy.signal import butter, sosfilt, stft

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "audio", "v7")
API = os.environ.get("COMFY_API", "http://127.0.0.1:8188")
CKPT = "ace_step_v1_3.5b.safetensors"
SR = 44100
STEPS, CFG, SHIFT, TONEMAP = 50, 5.0, 5.0, 1.0
TRACKS = {
    "battle_forest": dict(old="bgm_field.mp3", tags=(
        "instrumental, orchestral, acoustic guitar, flute, clarinet, pizzicato strings, bright adventure, cheerful, "
        "upbeat, lively drum kit, energetic, major key, 120 bpm, video game battle music")),
    "boss": dict(old="bgm_boss.mp3", tags=(
        "instrumental, epic orchestral, intense, tense, minor key, 140 bpm, powerful drums, timpani, taiko, "
        "driving staccato strings, brass stabs, energetic from the first bar, video game boss battle music")),
    # 2차(docs/overhaul/MUSIC_BRIEF_R2.md). 'choir pad'는 사람 목소리 금지 규칙과 부딪혀 'warm string pad'로 바꿈.
    "title": dict(dur=(60, 75), bpm=(96, 104), mode="major", tags=(
        "instrumental, orchestral, warm strings, flute melody, acoustic guitar, light percussion, hopeful, adventurous, "
        "wide open field, major key, 100 bpm, video game title screen music")),
    "battle_cave": dict(dur=(60, 90), bpm=(116, 122), mode="minor", tags=(
        "instrumental, orchestral, celesta, glockenspiel, low staccato strings, warm string pad, mysterious, starry, "
        "slightly tense, dorian mode, 120 bpm, steady drums, video game battle music")),
    "battle_city": dict(dur=(60, 90), bpm=(128, 134), mode="minor", tags=(
        "instrumental, orchestral, bold brass riffs, driving strings, heavy percussion, light electric guitar, fiery, "
        "determined, minor key, 130 bpm, video game battle music")),
    "king": dict(dur=(70, 90), bpm=(140, 150), mode="minor", tags=(
        "instrumental, epic orchestral, massive brass, warm string pad, timpani rolls, taiko, fast staccato strings, grand, "
        "final battle, minor key, 145 bpm, energetic from the first bar, video game final boss music")),
    "versus": dict(dur=(60, 90), bpm=(124, 128), mode="minor", tags=(
        "instrumental, hybrid orchestral, synth bass, pulsing strings, steady kick drum, competitive, focused, minor key, "
        "126 bpm, video game versus mode music")),
    "versus_final": dict(dur=(60, 75), bpm=(150, 160), mode="minor", tags=(
        "instrumental, hybrid orchestral, rising strings, fast drums, brass hits, synth arpeggio, intense, climax, "
        "relentless, minor key, 155 bpm, video game final round music")),
    "win": dict(jingle=True, mode="major", tags=(
        "instrumental, orchestral fanfare, brass, bright strings, cymbal swell, triumphant, major key, short victory jingle")),
    "lose": dict(jingle=True, mode="minor", tags=(
        "instrumental, soft strings, solo piano, descending melody, gentle, sad, minor key, short defeat jingle")),
}


def graph(track, seconds, seed):
    return {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": CKPT}},
        "2": {"class_type": "ModelSamplingSD3", "inputs": {"model": ["1", 0], "shift": SHIFT}},
        "3": {"class_type": "LatentOperationTonemapReinhard", "inputs": {"multiplier": TONEMAP}},
        "4": {"class_type": "LatentApplyOperationCFG", "inputs": {"model": ["2", 0], "operation": ["3", 0]}},
        "5": {"class_type": "TextEncodeAceStepAudio", "inputs": {"clip": ["1", 1], "tags": TRACKS[track]["tags"], "lyrics": "[instrumental]", "lyrics_strength": 1.0}},
        "6": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["5", 0]}},
        "7": {"class_type": "EmptyAceStepLatentAudio", "inputs": {"seconds": seconds, "batch_size": 1}},
        "8": {"class_type": "KSampler", "inputs": {"model": ["4", 0], "positive": ["5", 0], "negative": ["6", 0], "latent_image": ["7", 0],
              "seed": seed, "steps": STEPS, "cfg": CFG, "sampler_name": "euler", "scheduler": "simple", "denoise": 1.0}},
        "9": {"class_type": "VAEDecodeAudio", "inputs": {"samples": ["8", 0], "vae": ["1", 2]}},
        "10": {"class_type": "SaveAudio", "inputs": {"audio": ["9", 0], "filename_prefix": "td_music"}},
    }


def raw_path(folder, track, seed):
    return os.path.join(folder, f"{track}_{seed}.flac")


def gen(folder, track, seconds, seed):
    req = urllib.request.Request(API + "/prompt", json.dumps({"prompt": graph(track, seconds, seed)}).encode(), {"Content-Type": "application/json"})
    pid = json.load(urllib.request.urlopen(req))["prompt_id"]
    t0 = time.time()
    while True:
        h = json.load(urllib.request.urlopen(f"{API}/history/{pid}"))
        if pid in h:
            break
        time.sleep(1)
    if h[pid]["status"]["status_str"] != "success":
        raise RuntimeError(json.dumps(h[pid]["status"])[-2000:])
    out = h[pid]["outputs"]["10"]["audio"][0]
    q = urllib.parse.urlencode({k: out[k] for k in ("filename", "subfolder", "type")})
    with urllib.request.urlopen(f"{API}/view?{q}") as r, open(raw_path(folder, track, seed), "wb") as f:
        f.write(r.read())
    print(f"{track} seed={seed} {seconds}s done in {time.time() - t0:.0f}s", flush=True)


def ffmpeg(args, data=None):
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-y"] + args, input=data, capture_output=True)
    if p.returncode:
        raise RuntimeError(p.stderr.decode("utf8", "replace")[-1500:])
    return p


PIPE = ["-f", "f32le", "-ar", str(SR), "-ac", "2"]


def load(path):
    return np.frombuffer(ffmpeg(["-i", path] + PIPE + ["pipe:1"]).stdout, np.float32).reshape(-1, 2).copy()


def features(y):
    hop = 512
    f, _, z = stft(y.mean(1), SR, nperseg=4096, noverlap=4096 - hop, boundary="zeros")
    mag = np.abs(z)
    logm = np.log1p(mag * 1000)
    onset = np.maximum(np.diff(logm, axis=1, prepend=logm[:, :1]), 0).sum(0)
    onset = np.maximum(onset - np.convolve(onset, np.ones(43) / 43, "same"), 0)
    band = (f > 55) & (f < 2000)
    pc = np.round(12 * np.log2(f[band] / 440) + 69).astype(int) % 12
    chroma = np.stack([mag[band][pc == k].sum(0) for k in range(12)])
    edges = np.geomspace(40, 16000, 17)
    bands = np.stack([logm[(f >= a) & (f < b)].mean(0) for a, b in zip(edges[:-1], edges[1:]) if ((f >= a) & (f < b)).any()])
    return onset, chroma, bands, SR / hop


def pulse_of(onset, fps):
    """자기상관에서 가장 뚜렷한 박 간격(초)과 세기. 목표 템포를 가정하지 않는다."""
    o = onset - onset.mean()
    n = len(o)
    f = np.fft.rfft(o, 2 * n)
    ac = np.fft.irfft(f * np.conj(f))[:n]
    ac /= ac[0]
    k = max(range(int(.25 * fps), int(1.1 * fps)), key=lambda i: ac[i])
    return k / fps, float(ac[k])


def key_of(chroma):
    maj = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
    mn = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
    v = chroma.mean(1)
    names = "C C# D D# E F F# G G# A A# B".split()
    r = [(np.corrcoef(v, np.roll(pr, k))[0, 1], names[k], m) for pr, m in ((maj, "major"), (mn, "minor")) for k in range(12)]
    c, n, m = max(r)
    return f"{n} {m}", round(float(c), 2)


def rms(a):
    return float(np.sqrt(np.mean(a.astype(np.float64) ** 2)) + 1e-12)


def find_loop(y, track):
    """60~90초. 끝 지점 앞뒤의 리듬·화성이 시작 지점 앞뒤와 겹치는 구간을 직접 찾는다."""
    onset, chroma, bands, fps = features(y)
    feat = np.concatenate([chroma / (np.linalg.norm(chroma, axis=0) + 1e-9) * 2, (bands - bands.mean()) / (bands.std() + 1e-9) / 2])
    pre, post = int(2 * fps), int(6 * fps)
    sec = np.array([rms(y[i:i + SR]) for i in range(0, len(y) - SR, SR)])
    med = np.median(sec)
    low = sosfilt(butter(4, 150, fs=SR, output="sos"), y.mean(1))  # 북·베이스 대역
    lows = np.array([rms(low[i:i + SR]) for i in range(0, len(low) - SR, SR // 2)])  # 0.5초 간격
    low_med = np.median(lows)
    # 시작 후보: 0.5~24초의 센 타격 (1초 안에서 가장 센 것)
    half = int(.5 * fps)
    peaks = [i for i in range(pre, int(24 * fps)) if onset[i] > 0 and onset[i] == onset[i - half:i + half].max()]
    cands = []
    for i in peaks:
        a = onset[i - pre:i + post]
        a = a - a.mean()
        dmin, dmax = TRACKS[track].get("dur", (60, 90))
        lo, hi = i + int(dmin * fps), min(i + int(dmax * fps), len(onset) - post)
        if hi - lo < 10:
            continue
        seg = onset[lo - pre:hi + post]
        win = np.lib.stride_tricks.sliding_window_view(seg, len(a))
        win = win - win.mean(1, keepdims=True)
        corr = win @ a / (np.linalg.norm(win, axis=1) * np.linalg.norm(a) + 1e-9)
        fa = feat[:, i - pre:i + post]
        for k in np.argsort(corr)[::-1][:12]:
            j = lo + int(k)
            fb = feat[:, j - pre:j + post]
            sim = float((fa * fb).sum() / (np.linalg.norm(fa) * np.linalg.norm(fb) + 1e-9))
            s0, dur = i / fps, (j - i) / fps
            body = sec[int(s0):int(s0 + dur)]
            head = rms(y[int(s0 * SR):int((s0 + 4) * SR)]) / med
            dip = float(body.min() / med)
            tail = float(lows[int(2 * (s0 + dur - 7)):int(2 * (s0 + dur))].min() / low_med)  # 반복 직전에 북이 빠지지 않게
            gap = float((lows[int(2 * s0):int(2 * (s0 + dur))] < .3 * low_med).mean())  # 북이 빠진 비율
            score = -3 * gap + sim + float(corr[k]) + .25 * min(head, 1.2) + .35 * min(dip, .7) + .5 * min(tail, .6)
            cands.append((score, s0, j / fps, float(corr[k]), sim, head, dip, tail, gap))
    if not cands:
        raise RuntimeError("반복 후보 없음")
    score, s, e, rhythm, sim, head, dip, tail, gap = max(cands)
    period, strength = pulse_of(onset[int(s * fps):int(e * fps)], fps)
    return dict(pulse_s=round(period, 3), pulse_strength=round(strength, 2), key=key_of(chroma)[0], start=round(float(s), 3),
                end=round(float(e), 3), seconds=round(float(e - s), 2), seam_rhythm=round(rhythm, 3), seam_similarity=round(sim, 3),
                first4s_vs_median=round(float(head), 2), quietest_1s_vs_median=round(dip, 2), tail_low_vs_median=round(tail, 2),
                drum_gap_ratio=round(gap, 3), score=round(float(score), 3))


def cut_loop(y, info):
    """끝(e) 뒤의 소리를 시작(s) 머리에 겹쳐 녹임 → 마지막 샘플 다음이 원래 곡의 다음 샘플. 페이드 아웃 없음."""
    s, e, x = int(info["start"] * SR), int(info["end"] * SR), int(.12 * SR)
    ref = y[s - 2000 if s >= 2000 else 0:s + x].mean(1)
    best = max(range(-882, 883, 2), key=lambda d: float(np.dot(ref, y[e + d - (s - max(s - 2000, 0)):e + d + x].mean(1))))
    e += best
    loop = y[s:e].copy()
    t = np.linspace(0, np.pi / 2, x)[:, None]
    loop[:x] = y[e:e + x] * np.cos(t) + y[s:s + x] * np.sin(t)
    return loop


# 가운데 북이 얇아지는 구간을 건너뛰는 곡: (시작, 건너뛰기 직전, 다시 시작, 끝) 탐색 범위(원본 초)
SPLICE = {("battle_forest", 41): ((19, 22), (42.5, 45), (73, 76), (114, 118.5))}


def best_join(onset, feat, fps, out_range, in_range):
    """out 지점에서 in 지점으로 건너뛸 때 앞 2초·뒤 4초의 리듬·화성이 가장 겹치는 (점수, out, in, 리듬, 화성)."""
    pre, post, half = int(2 * fps), int(4 * fps), int(.3 * fps)

    def peaks(a, b):
        return [i for i in range(int(a * fps), min(int(b * fps), len(onset) - post)) if onset[i] > 0 and onset[i] == onset[i - half:i + half].max()]

    def unit(v):
        v = v - v.mean()
        return v / (np.linalg.norm(v) + 1e-9)

    ins = peaks(*in_range)
    best = None
    for o in peaks(*out_range):
        for i in ins:
            c = float(unit(onset[o - pre:o + post]) @ unit(onset[i - pre:i + post]))
            fa, fb = feat[:, o - pre:o + post], feat[:, i - pre:i + post]
            sim = float((fa * fb).sum() / (np.linalg.norm(fa) * np.linalg.norm(fb) + 1e-9))
            if best is None or c + sim > best[0]:
                best = (c + sim, o / fps, i / fps, c, sim)
    return best


def aligned(y, out_at, in_at):
    """이어지는 두 지점의 파형을 ±20ms 안에서 맞춘 out 지점(샘플)."""
    o, i, x = int(out_at * SR), int(in_at * SR), int(.12 * SR)
    ref = y[i - 2000:i + x].mean(1)
    return o + max(range(-882, 883, 2), key=lambda d: float(np.dot(ref, y[o + d - 2000:o + d + x].mean(1))))


def splice(y, ranges):
    onset, chroma, bands, fps = features(y)
    feat = np.concatenate([chroma / (np.linalg.norm(chroma, axis=0) + 1e-9) * 2, (bands - bands.mean()) / (bands.std() + 1e-9) / 2])
    start, cut, resume, end = ranges
    j1 = best_join(onset, feat, fps, cut, resume)
    j2 = best_join(onset, feat, fps, end, start)
    a, b, e, s = aligned(y, j1[1], j1[2]), int(j1[2] * SR), aligned(y, j2[1], j2[2]), int(j2[2] * SR)
    x = int(.12 * SR)
    t = np.linspace(0, np.pi / 2, x)[:, None]
    first, second = y[s:a].copy(), y[b:e].copy()
    second[:x] = y[a:a + x] * np.cos(t) + y[b:b + x] * np.sin(t)
    first[:x] = y[e:e + x] * np.cos(t) + y[s:s + x] * np.sin(t)
    info = dict(parts=[[round(s / SR, 3), round(a / SR, 3)], [round(b / SR, 3), round(e / SR, 3)]], seconds=round((a - s + e - b) / SR, 2),
                middle_join_rhythm=round(j1[3], 3), middle_join_similarity=round(j1[4], 3), seam_rhythm=round(j2[3], 3), seam_similarity=round(j2[4], 3))
    return np.concatenate([first, second]), info


def lufs(y):
    err = ffmpeg(PIPE + ["-i", "pipe:0", "-af", "ebur128=peak=true", "-f", "null", "-"], y.astype(np.float32).tobytes()).stderr.decode()
    summ = err[err.rindex("Summary:"):]
    return float(re.search(r"I:\s+(-?[\d.]+) LUFS", summ).group(1)), float(re.search(r"Peak:\s+(-?[\d.]+) dBFS", summ).group(1))


def normalize(y, target=-16.0):
    """반복 이음새가 유지되도록 3번 이어 붙여 처리한 뒤 가운데만 사용."""
    n = len(y)
    z = np.tile(y, (3, 1))
    gain = target - lufs(y)[0]
    for _ in range(6):
        out = ffmpeg(PIPE + ["-i", "pipe:0", "-af", f"volume={gain}dB,alimiter=limit=0.84:level=false:latency=true"] + PIPE + ["pipe:1"], z.astype(np.float32).tobytes()).stdout
        mid = np.frombuffer(out, np.float32).reshape(-1, 2)[n:2 * n].copy()
        diff = target - lufs(mid)[0]
        if abs(diff) < .05:
            break
        gain += diff
    return mid


def normalize_once(y, target=-16.0):
    """반복하지 않는 짧은 곡: 앞뒤를 이어 붙이지 않고 음량만 맞춤."""
    gain = target - lufs(y)[0]
    out = ffmpeg(PIPE + ["-i", "pipe:0", "-af", f"volume={gain}dB,alimiter=limit=0.84:level=false:latency=true"] + PIPE + ["pipe:1"], y.astype(np.float32).tobytes()).stdout
    return np.frombuffer(out, np.float32).reshape(-1, 2).copy()


def save_mp3(y, path, rate):
    ffmpeg(PIPE + ["-i", "pipe:0", "-c:a", "libmp3lame", "-b:a", rate, path], y.astype(np.float32).tobytes())


def master(folder, track, seed):
    y = load(raw_path(folder, track, seed))
    if (track, seed) in SPLICE:
        raw, info = splice(y, SPLICE[track, seed])
        onset, chroma, _, fps = features(raw)
        period, strength = pulse_of(onset, fps)
        info.update(pulse_s=round(period, 3), pulse_strength=round(strength, 2), key=key_of(chroma)[0])
    else:
        info = find_loop(y, track)
        raw = cut_loop(y, info)
    loop = normalize(raw)
    os.makedirs(os.path.join(OUT, "preview"), exist_ok=True)
    final = os.path.join(OUT, f"{track}.mp3")
    save_mp3(loop, final, "160k")
    off = -16.0 - lufs(load(final))[0]  # mp3 변환에서 빠지는 만큼 보정
    if abs(off) > .15:
        loop = normalize(raw, -16.0 + off)
        save_mp3(loop, final, "160k")
    if "old" in TRACKS[track]:
        old = normalize(load(os.path.join(ROOT, "assets", "audio", TRACKS[track]["old"]))[:15 * SR])
        new = load(final)[:20 * SR]
        ramp = np.linspace(0, 1, int(.03 * SR))[:, None]
        old[-len(ramp):] *= ramp[::-1]
        new[-len(ramp):] *= ramp[::-1]
        save_mp3(np.concatenate([old, np.zeros((SR // 2, 2), np.float32), new]), os.path.join(OUT, "preview", f"compare_{track}.mp3"), "192k")
    i, peak = lufs(load(final))
    seam = float(np.abs(loop[0] - loop[-1]).max())
    typical = float(np.percentile(np.abs(np.diff(loop, axis=0)), 99.9))
    print(json.dumps(dict(track=track, seed=seed, **info, lufs=i, true_peak=peak, mp3_seconds=round(len(load(final)) / SR, 3),
                          loop_seconds=round(len(loop) / SR, 3), seam_step=round(seam, 4), step_p999=round(typical, 4)), ensure_ascii=False))


if __name__ == "__main__":
    cmd, folder, track = sys.argv[1], sys.argv[2], sys.argv[3]
    os.makedirs(folder, exist_ok=True)
    if cmd == "gen":
        for seed in sys.argv[5:]:
            gen(folder, track, float(sys.argv[4]), int(seed))
    elif cmd == "scan":
        for seed in sys.argv[4:]:
            print(seed, json.dumps(find_loop(load(raw_path(folder, track, int(seed))), track), ensure_ascii=False), flush=True)
    elif cmd == "master":
        master(folder, track, int(sys.argv[4]))
