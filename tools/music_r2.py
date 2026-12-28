"""2차 7곡 일괄: 그래픽카드 차례 대기 → 후보 생성 → 목소리·박자·조성·북 빠짐·이음새 측정 → 곡별 1개 선정.
  <ComfyUI .venv python> tools/music_r2.py run <원본폴더> <whisper 있는 python>
  <ComfyUI .venv python> tools/music_r2.py finish <원본폴더>      선정 곡 마스터링 + 미리듣기
진행·결과는 <원본폴더>/results.json. ComfyUI는 8190에 직접 띄움(COMFY_PATHS=모델 경로 yaml), WAIT_API(기본 8189)의 작업이 끝날 때까지 기다림."""
import json, os, subprocess, sys, time, urllib.request
import numpy as np
import music_ace as m

HERE = os.path.dirname(os.path.abspath(__file__))
WAIT_API = os.environ.get("WAIT_API", "http://127.0.0.1:8189")
NAMES = ["title", "battle_cave", "battle_city", "king", "versus", "versus_final", "win", "lose"]
ROUNDS, PER_ROUND = 3, 6


def say(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def queue_len(api):
    try:
        q = json.load(urllib.request.urlopen(api + "/queue", timeout=10))
        return len(q["queue_running"]) + len(q["queue_pending"])
    except ConnectionError:
        return 0
    except urllib.error.URLError as e:
        return 0 if isinstance(e.reason, ConnectionError) else 1
    except TimeoutError:
        return 1


def other_busy():
    ps = "Get-CimInstance Win32_Process -Filter \"Name='python.exe'\" | Where-Object { $_.CommandLine -match ' anim\\.py |gen\\.py' -and $_.CommandLine -notmatch 'wait\\.py' } | Measure-Object | ForEach-Object Count"
    anim = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True).stdout.strip()
    return queue_len(WAIT_API) > 0 or anim not in ("", "0")


def wait_first():
    """다른 생성 작업이 끝나는 대로 바로 시작."""
    quiet = 0
    say("다른 생성 작업이 끝나길 기다림")
    while quiet < 1:
        quiet = 0 if other_busy() else quiet + 1
        time.sleep(10)
    say("영상 작업 끝남. 8189의 쉬는 모델만 내림(프로세스는 그대로).")
    free(WAIT_API)


def free(api):
    try:
        req = urllib.request.Request(api + "/free", json.dumps({"unload_models": True, "free_memory": True}).encode(), {"Content-Type": "application/json"})
        urllib.request.urlopen(req, timeout=30).read()
    except Exception as e:
        say("free 실패", api, e)


def start_comfy(folder):
    """설치돼 있는 ComfyUI를 8190에 따로 띄움(8188은 ACE 모델 경로가 없음). 끝나면 stop_comfy로 내려 그래픽카드를 비움."""
    root = os.path.dirname(os.path.dirname(os.path.dirname(sys.executable)))  # .../ComfyUI
    log = open(os.path.join(folder, "comfy.log"), "w", encoding="utf8")
    p = subprocess.Popen([sys.executable, "main.py", "--port", "8190", "--listen", "127.0.0.1",
                          "--extra-model-paths-config", os.environ["COMFY_PATHS"],
                          "--output-directory", os.path.join(folder, "out"), "--database-url", "sqlite:///:memory:"],
                         cwd=root, stdout=log, stderr=subprocess.STDOUT)
    m.API = "http://127.0.0.1:8190"
    for _ in range(180):
        if p.poll() is not None:
            break
        try:
            urllib.request.urlopen(m.API + "/queue", timeout=5).read()
            return p
        except OSError:
            time.sleep(2)
    stop_comfy(p)
    raise RuntimeError("ComfyUI 시작 실패: " + os.path.join(folder, "comfy.log"))


def stop_comfy(p):
    subprocess.run(["taskkill", "/T", "/F", "/PID", str(p.pid)], capture_output=True)


def measure_loop(folder, name, seed):
    t = m.TRACKS[name]
    y = m.load(m.raw_path(folder, name, seed))
    info = m.find_loop(y, name)
    loop = m.cut_loop(y, info)
    onset, chroma, _, fps = m.features(loop)
    raw = 60 / m.pulse_of(onset, fps)[0]
    lo, hi = t["bpm"]
    bpm = min((raw * k for k in (.5, 1, 2)), key=lambda b: abs(np.log(b / ((lo + hi) / 2))))
    off = max(lo - bpm, bpm - hi, 0) / ((lo + hi) / 2)
    key = m.key_of(chroma)[0]
    head = m.rms(loop[:3 * m.SR]) / m.rms(loop)
    bad = []
    if off > .04:
        bad.append(f"빠르기 {bpm:.0f}bpm(요청 {lo}~{hi})")
    if not key.endswith(t["mode"]):
        bad.append(f"조성 {key}(요청 {t['mode']})")
    if name != "title" and info["drum_gap_ratio"] > .05:
        bad.append(f"북 빠짐 {info['drum_gap_ratio']:.0%}")
    if info["seam_similarity"] < .7 or info["seam_rhythm"] < .4:
        bad.append(f"이음새 겹침 약함({info['seam_rhythm']}/{info['seam_similarity']})")
    if name in ("title", "king") and head < .7:
        bad.append(f"첫 3초가 약함(전체의 {head:.0%})")
    score = info["score"] - 8 * off - (.6 if not key.endswith(t["mode"]) else 0)
    if name in ("title", "king"):
        score -= 2 * max(0, .8 - head)
    if name == "title":
        score += 3 * info["drum_gap_ratio"] * .8  # 가벼운 북이 요청이라 빠짐 감점을 줄임
    return dict(info, bpm=round(float(bpm), 1), key=key, head3s=round(float(head), 2), score=round(float(score), 3), bad=bad)


def jingle_cut(y):
    """소리 시작부터 4~6초 사이 가장 조용한 지점에서 자르고 0.4초 페이드."""
    n = m.SR // 20
    env = np.array([m.rms(y[i:i + n]) for i in range(0, len(y) - n, n)])
    s = int(np.argmax(env > .15 * env.max()))
    a, b = s + 80, min(s + 120, len(env))
    e = a + int(np.argmin(env[a:b]))
    clip = y[s * n:e * n].copy()
    f = int(.4 * m.SR)
    clip[-f:] *= np.linspace(1, 0, f)[:, None]
    clip[:200] *= np.linspace(0, 1, 200)[:, None]
    return clip, float(env[e] / env[s:e].max())


def measure_jingle(folder, name, seed):
    clip, tail = jingle_cut(m.load(m.raw_path(folder, name, seed)))
    _, chroma, _, _ = m.features(clip)
    key, conf = m.key_of(chroma)
    bad = [] if key.endswith(m.TRACKS[name]["mode"]) else [f"조성 {key}(요청 {m.TRACKS[name]['mode']})"]
    if tail > .5:
        bad.append(f"끝이 덜 잦아듦({tail:.0%})")
    half = len(clip) // 2
    cent = []
    for part in (clip[:half], clip[half:]):
        sp = np.abs(np.fft.rfft(part.mean(1)))
        cent.append(float((np.fft.rfftfreq(len(part), 1 / m.SR) * sp).sum() / sp.sum()))
    score = (conf if not bad else conf - 1) - tail
    if name == "lose":
        score += .5 * np.clip((cent[0] - cent[1]) / cent[0], -.5, .5)
    return dict(seconds=round(len(clip) / m.SR, 2), key=key, key_conf=conf, tail=round(tail, 2), score=round(float(score), 3), bad=bad)


def run(folder, whisper_py):
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, "results.json")
    res = json.load(open(path, encoding="utf8")) if os.path.exists(path) else {}
    wait_first()
    server = start_comfy(folder)
    try:
        for rnd in range(ROUNDS):
            for k, name in enumerate(NAMES):
                t = m.TRACKS[name]
                r = res.setdefault(name, {"cands": {}, "seconds_spent": 0, "rounds": 0})
                if any(not c["bad"] and not c["voice"] for c in r["cands"].values()) or r["rounds"] > rnd:
                    continue
                while other_busy():
                    time.sleep(30)
                t0 = time.time()
                seeds = [1000 * (rnd + 1) + 100 * k + i for i in range(PER_ROUND)]
                done = []
                for seed in seeds:
                    for attempt in (1, 2):
                        try:
                            if not os.path.exists(m.raw_path(folder, name, seed)):
                                m.gen(folder, name, 20 if t.get("jingle") else 120, seed)
                            done.append(seed)
                            break
                        except Exception as e:
                            say("생성 실패", name, seed, str(e)[-400:])
                            time.sleep(60)
                gen_s = time.time() - t0
                out = subprocess.run([whisper_py, os.path.join(HERE, "vocal_check.py")] + [m.raw_path(folder, name, s) for s in done],
                                     capture_output=True, text=True, encoding="utf8", env=dict(os.environ, PYTHONIOENCODING="utf-8"))
                if out.returncode:
                    raise RuntimeError(out.stderr[-1500:])
                voices = [json.loads(l) for l in out.stdout.splitlines() if l.startswith("{")]
                for seed, v in zip(done, voices):
                    try:
                        c = (measure_jingle if t.get("jingle") else measure_loop)(folder, name, seed)
                    except Exception as e:
                        c = dict(score=-99, bad=[f"측정 실패: {e}"])
                    c.update(voice=v["voice"], vad_s=v["vad_s"], words=v["words"])
                    r["cands"][str(seed)] = c
                    say(name, seed, json.dumps(c, ensure_ascii=False))
                r["rounds"] = rnd + 1
                r["seconds_spent"] = round(r["seconds_spent"] + time.time() - t0)
                r["gen_seconds"] = round(r.get("gen_seconds", 0) + gen_s)
                json.dump(res, open(path, "w", encoding="utf8"), ensure_ascii=False, indent=1)
    finally:
        stop_comfy(server)
    say("후보 생성 끝")


def pick(r):
    ok = [(s, c) for s, c in r["cands"].items() if not c["voice"] and c["score"] > -99]
    clean = [x for x in ok if not x[1]["bad"]]
    return max(clean or ok, key=lambda x: (-len(x[1]["bad"]), x[1]["score"]))


def finish(folder):
    res = json.load(open(os.path.join(folder, "results.json"), encoding="utf8"))
    chosen, parts, lines, at = {}, [], [], 0.0
    for name in NAMES:
        t0 = time.time()
        seed, c = pick(res[name])
        final = os.path.join(m.OUT, f"{name}.mp3")
        if m.TRACKS[name].get("jingle"):
            clip = jingle_cut(m.load(m.raw_path(folder, name, int(seed))))[0]
            m.save_mp3(m.normalize_once(clip), final, "160k")
        else:
            m.master(folder, name, int(seed))
        y = m.load(final)
        i, peak = m.lufs(y)
        chosen[name] = dict(c, seed=int(seed), lufs=i, true_peak=peak, mp3_seconds=round(len(y) / m.SR, 2),
                            master_seconds=round(time.time() - t0), spent_seconds=res[name]["seconds_spent"],
                            candidates=len(res[name]["cands"]), rounds=res[name]["rounds"],
                            voice_rejected=sum(x["voice"] for x in res[name]["cands"].values()))
        say(name, json.dumps(chosen[name], ensure_ascii=False))
        part = y[:15 * m.SR].copy()
        f = int(.3 * m.SR)
        if not m.TRACKS[name].get("jingle"):
            part[-f:] *= np.linspace(1, 0, f)[:, None]
        lines.append(f"{int(at // 60)}:{at % 60:04.1f}  {name}  ({len(part) / m.SR:.1f}초, 시드 {seed})")
        gap = np.zeros((int(.7 * m.SR), 2), np.float32)
        parts += [part, gap]
        at += (len(part) + len(gap)) / m.SR
    pv = os.path.join(m.OUT, "preview")
    os.makedirs(pv, exist_ok=True)
    m.save_mp3(np.concatenate(parts[:-1]), os.path.join(pv, "preview_r2.mp3"), "192k")
    open(os.path.join(pv, "preview_r2.txt"), "w", encoding="utf8").write("preview_r2.mp3 시작 시각 (분:초)\n" + "\n".join(lines) + "\n")
    json.dump(chosen, open(os.path.join(folder, "chosen.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
    say("\n".join(lines))


if __name__ == "__main__":
    if sys.argv[1] == "run":
        run(sys.argv[2], sys.argv[3])
    else:
        finish(sys.argv[2])
