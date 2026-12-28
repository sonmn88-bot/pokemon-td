"""사람 목소리 검사(CPU, 설치돼 있는 faster-whisper). python tools/vocal_check.py <오디오...> → 파일별 JSON 한 줄.
말·노래 가사는 잡지만 가사 없는 합창·허밍은 놓칠 수 있음."""
import json, os, re, subprocess, sys
import numpy as np
from faster_whisper import WhisperModel
from faster_whisper.vad import VadOptions, get_speech_timestamps

model = WhisperModel("mobiuslabsgmbh/faster-whisper-large-v3-turbo", device="cpu", compute_type="int8",
                     cpu_threads=os.cpu_count() or 8, local_files_only=True)
for path in sys.argv[1:]:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", "16000", "pipe:1"], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.float32)
    vad = sum(t["end"] - t["start"] for t in get_speech_timestamps(a, VadOptions(threshold=0.35))) / 16000
    segs, _ = model.transcribe(a, beam_size=1, temperature=0.0, condition_on_previous_text=False)
    words = [s.text.strip() for s in segs
             if s.no_speech_prob < 0.4 and s.avg_logprob > -0.8 and len(re.findall(r"\w+", s.text)) >= 3]
    print(json.dumps(dict(file=path, vad_s=round(vad, 2), words=words[:5], voice=bool(vad >= 1.5 or words)), ensure_ascii=False), flush=True)
