#!/usr/bin/env python3
"""Local narration for the creative worker.

Kokoro (Apache-2.0 code and weights, run through kokoro-onnx, MIT) speaks each line; faster-whisper
(MIT) then listens to the result. That gives two things: word timings for the subtitles, and a
check that the voice said what the script says (word and letter error rates). Nothing leaves the machine.

stdin:  {"voice": "if_sara", "speed": 1.0, "model_dir": "...", "out_dir": "...",
         "lexicon": {"iGerald": "ai Gerald"},
         "lines": [{"id": "s1", "show": "text on screen", "say": "optional spoken form"}]}
stdout: {"lines": [{"id", "wav", "dur", "words": [{"w", "s", "e"}], "heard", "wer"}], "engine": {...}}
"""
import json, os, re, subprocess, sys, difflib
import numpy as np
import soundfile as sf

SR = 24000


def norm(tok):
    return re.sub(r"[^\w]", "", tok.lower())


UNITS = "zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove".split()
TENS = "venti trenta quaranta cinquanta sessanta settanta ottanta novanta".split()


EN_UNITS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
EN_TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split()


def number(n, lang="it"):
    """A whole number below a million, as it is spoken."""
    if lang == "en":
        if n < 20:
            return EN_UNITS[n]
        if n < 100:
            return EN_TENS[n // 10 - 2] + ("" if not n % 10 else " " + EN_UNITS[n % 10])
        big, name = (100, " hundred") if n < 1000 else (1000, " thousand")
        rest = n % big
        return number(n // big, lang) + name + ("" if not rest else (" and " if rest < 100 else " ") + number(rest, lang))
    if n < 20:
        return UNITS[n]
    if n < 100:
        t, u = TENS[n // 10 - 2], n % 10
        return t if not u else (t[:-1] if u in (1, 8) else t) + ("tré" if u == 3 else UNITS[u])
    if n < 1000:
        return ("" if n < 200 else UNITS[n // 100]) + "cento" + ("" if not n % 100 else number(n % 100))
    return ("mille" if n < 2000 else number(n // 1000) + "mila") + ("" if not n % 1000 else number(n % 1000))


def in_words(text, lang="it"):
    """Digits as words (below a million), and "0.6" as it is spoken: the listener writes "23" for "ventitré" and "64 .000" for "sessantaquattromila"."""
    text = re.sub(r"(?<![\d.,])[1-9]\d{0,2}(?:\s*[.,]\d{3})+(?!\d)", lambda m: re.sub(r"\D", "", m.group()), text)
    text = re.sub(r"(\d)\s*[.,](\d)", r"\1 point \2" if lang == "en" else r"\1 virgola \2", text)
    return re.sub(r"(?<![\w])\d{1,6}(?![\w])", lambda m: number(int(m.group()), lang), text.replace(":", " e " if lang == "it" else " "))


def tokens(text):
    return [t for t in text.split() if norm(t)]


def transfer(src, dst):
    """src: [(token, s, e)], dst: [token] -> [(token, s, e)] aligned by spelling, gaps spread evenly."""
    a = [norm(t) for t, _, _ in src]
    b = [norm(t) for t in dst]
    out = [None] * len(dst)
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(a=a, b=b, autojunk=False).get_opcodes():
        if op == "equal":
            for k in range(i2 - i1):
                out[j1 + k] = (dst[j1 + k], src[i1 + k][1], src[i1 + k][2])
        elif op == "replace":
            s, e = src[i1][1], src[i2 - 1][2]
            n = j2 - j1
            for k in range(n):
                out[j1 + k] = (dst[j1 + k], s + (e - s) * k / n, s + (e - s) * (k + 1) / n)
    # insertions: borrow the neighbour's edge
    for j in range(len(out)):
        if out[j] is None:
            prev = next((out[k] for k in range(j - 1, -1, -1) if out[k]), None)
            nxt = next((out[k] for k in range(j + 1, len(out)) if out[k]), None)
            s = prev[2] if prev else (nxt[1] if nxt else 0.0)
            e = nxt[1] if nxt else s + 0.25
            out[j] = (dst[j], s, max(s + 0.05, min(e, s + 0.4)))
    return out


def wer(ref, hyp):
    # elisions ("l'abbiamo") are written "l 'abbiamo" by the listener: compare the parts
    split = lambda x: [norm(t) for t in tokens(re.sub(r"['\u2019]", " ", x))]
    return distance([t for t in split(ref) if t], [t for t in split(hyp) if t])


def letters(ref, hyp):
    """Same comparison on letters without spaces: "con ai" heard as "conai" is the same speech."""
    return distance(list(norm(ref.replace(" ", ""))), list(norm(hyp.replace(" ", ""))))


def distance(r, h):
    d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            cur = min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1]))
            prev, d[j] = d[j], cur
    return d[len(h)] / max(1, len(r))


def trim(x, thr=0.006, pad=0.04):
    idx = np.where(np.abs(x) > thr)[0]
    if not len(idx):
        return x
    a = max(0, idx[0] - int(pad * SR)); b = min(len(x), idx[-1] + int(pad * 2 * SR))
    return x[a:b]


def to16k(path):
    ff = os.environ.get("FFMPEG_PATH", "ffmpeg")
    raw = subprocess.run([ff, "-v", "error", "-i", path, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


# The voice decides how the words are pronounced: a… American, b… British, i… Italian.
KOKORO_LANG = {"a": "en-us", "b": "en-gb", "i": "it"}


def main():
    job = json.load(sys.stdin)
    from kokoro_onnx import Kokoro
    from faster_whisper import WhisperModel
    md = job["model_dir"]
    kok = Kokoro(os.path.join(md, "kokoro-v1.0.onnx"), os.path.join(md, "voices-v1.0.bin"))
    whisper = WhisperModel(job.get("whisper", "small"), device="cpu", compute_type="int8")
    os.makedirs(job["out_dir"], exist_ok=True)
    lex = job.get("lexicon", {})
    res = []
    lang = job.get("lang", "it")
    for ln in job["lines"]:
        show = ln["show"]
        say = ln.get("say") or show
        for k, v in lex.items():
            say = re.sub(rf"\b{re.escape(k)}\b", v, say)
        voice = ln.get("voice") or job["voice"]
        wav = os.path.join(job["out_dir"], f"{ln['id']}.wav")
        base, best, takes = ln.get("speed") or job.get("speed", 1.0), None, 0
        # A line that is not heard clearly is spoken again, slower, up to twice. Only that line; the clearest take is kept.
        for f in (1.0, 0.92, 0.85):
            a, _ = kok.create(say, voice=voice, speed=base * f, lang=KOKORO_LANG.get(voice[:1], "it"))
            a = trim(np.asarray(a, np.float32)); takes += 1
            sf.write(wav, a, SR)
            segs, _ = whisper.transcribe(to16k(wav), language=job.get("lang", "it"), beam_size=5, word_timestamps=True, vad_filter=False)
            hs = [(w.word.strip(), float(w.start), float(w.end)) for s in segs for w in (s.words or []) if norm(w.word)]
            err = letters(in_words(say, lang), in_words(" ".join(t for t, _, _ in hs), lang))
            if best is None or err < best[0]:
                best = (err, a, hs)
            if err <= 0.1:
                break
        _, audio, heard = best
        sf.write(wav, audio, SR)
        heard_text = " ".join(t for t, _, _ in heard)
        on_say = transfer(heard, tokens(say)) if heard else [(t, 0, 0) for t in tokens(say)]
        on_show = transfer(on_say, tokens(show))
        res.append({
            "id": ln["id"], "wav": wav, "dur": round(len(audio) / SR, 3), "say": say,
            "words": [{"w": t, "s": round(s, 3), "e": round(e, 3)} for t, s, e in on_show],
            "takes": takes, "heard": heard_text, "wer": round(wer(in_words(say, lang), in_words(heard_text, lang)), 3), "ler": round(letters(in_words(say, lang), in_words(heard_text, lang)), 3),
        })
    json.dump({"lines": res, "engine": {"tts": "kokoro-v1.0 (kokoro-onnx)", "voice": job["voice"], "check": f"faster-whisper {job.get('whisper', 'small')}"}}, sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main()
