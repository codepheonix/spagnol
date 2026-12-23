#!/usr/bin/env python3
"""Measures a video the owner may use: shots, motion, colour, sound, speech, on-screen text.

Everything under "observed" is measured from the file, with timestamps. Everything under
"hypotheses" is an interpretation, names the measurements it rests on, and is never a fact about
why a video performed. Runs locally; the file is not sent anywhere.

usage: analyse.py <video> <out_dir>  -> JSON on stdout
PySceneDetect (BSD-3), OpenCV (Apache-2.0), faster-whisper (MIT), Tesseract when installed (Apache-2.0).
"""
import json, os, re, shutil, subprocess, sys, tempfile
import cv2
import numpy as np


def r(x, n=2):
    return None if x is None else round(float(x), n)


def audio(path, sr=16000):
    p = subprocess.run([os.environ.get("FFMPEG_PATH", "ffmpeg"), "-v", "error", "-i", path, "-vn", "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"], capture_output=True)
    return np.frombuffer(p.stdout, np.float32)


def shots(path):
    """Hard cuts (PySceneDetect) plus soft transitions and other large changes of picture.

    The soft ones are found by comparing pictures half a second apart: a change that is large in
    itself and against its surroundings. Checked against videos with known scene times. A change
    between two nearly identical pictures cannot be seen, and is not reported.
    """
    from scenedetect import ContentDetector, detect
    cap = cv2.VideoCapture(path); fps = cap.get(cv2.CAP_PROP_FPS) or 30; step = max(1, round(fps / 10)); S = []; i = 0
    while cap.grab():
        if i % step == 0:
            ok, f = cap.retrieve()
            if ok:
                S.append(cv2.GaussianBlur(cv2.resize(f, (54, 96), interpolation=cv2.INTER_AREA), (0, 0), 1.5))
        i += 1
    cap.release(); dur = i / fps; w = 5; dt = step / fps
    found = detect(path, ContentDetector(threshold=27, min_scene_len=8))
    cuts = [a.get_seconds() for a, _ in found][1:]
    D = np.array([float(cv2.absdiff(S[k + w], S[k]).mean()) for k in range(max(0, len(S) - w))])
    for k in range(len(D)):
        t = (k + w / 2) * dt; near = D[max(0, k - 6):k + 7]
        if D[k] >= 12 and D[k] == near.max() and D[k] / (np.median(D[max(0, k - 20):k + 20]) + 1) >= 3.4 and 0.6 < t < dur - 0.4 and all(abs(t - c) > 0.7 for c in cuts):
            cuts.append(t)
    e = [0.0, *sorted(cuts), dur]
    return [(e[k], e[k + 1]) for k in range(len(e) - 1) if e[k + 1] - e[k] > 0.1]


def sample(path, every=0.2):
    """Low-resolution samples: brightness, saturation, motion between samples, face count."""
    cap = cv2.VideoCapture(path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)); w = int(cap.get(3)); h = int(cap.get(4))
    step = max(1, int(round(fps * every))); out = []; prev = None
    xml = os.path.join(getattr(getattr(cv2, "data", None), "haarcascades", ""), "haarcascade_frontalface_default.xml")
    face = cv2.CascadeClassifier(xml) if os.path.exists(xml) else None  # OpenCV 5 no longer ships this file
    i = 0
    while True:
        if not cap.grab():
            break
        if i % step == 0:
            ok, f = cap.retrieve()
            if ok:
                s = cv2.resize(f, (180, max(2, int(180 * h / max(1, w)))), interpolation=cv2.INTER_AREA)
                g = cv2.cvtColor(s, cv2.COLOR_BGR2GRAY); hsv = cv2.cvtColor(s, cv2.COLOR_BGR2HSV)
                faces = None
                if face is not None and (i // step) % 5 == 0:
                    b = cv2.resize(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), (360, max(2, int(360 * h / max(1, w)))))
                    faces = len(face.detectMultiScale(b, 1.15, 7, minSize=(48, 48)))
                out.append({"t": i / fps, "luma": float(g.mean()), "sat": float(hsv[..., 1].mean()), "motion": 0.0 if prev is None else float(cv2.absdiff(g, prev).mean()), "faces": faces})
                prev = g
        i += 1
    cap.release()
    return {"fps": fps, "width": w, "height": h, "duration": i / fps, "faceCheck": face is not None}, out


def ocr(path, t, tmp):
    if not shutil.which("tesseract"):
        return None
    cap = cv2.VideoCapture(path); cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000); ok, f = cap.read(); cap.release()
    if not ok:
        return ""
    img = os.path.join(tmp, "f.png"); cv2.imwrite(img, cv2.cvtColor(f, cv2.COLOR_BGR2GRAY))
    langs = subprocess.run(["tesseract", "--list-langs"], capture_output=True, text=True).stdout.split()
    lang = "+".join([x for x in ("ita", "eng") if x in langs]) or "eng"
    p = subprocess.run(["tesseract", img, "-", "--psm", "11", "-l", lang, "tsv"], capture_output=True, text=True)
    words = [c[11] for c in (l.split("\t") for l in p.stdout.splitlines()[1:]) if len(c) > 11 and c[11].strip() and float(c[10]) > 60 and len(c[11].strip()) > 1]
    return " ".join(words)[:300]


def composition(f):
    """Where the detail of a picture sits, measured from its edges, and its three main colours. No judgement of taste."""
    g = cv2.cvtColor(cv2.resize(f, (90, 160) if f.shape[0] > f.shape[1] else (160, 90), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
    e = cv2.magnitude(cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)); tot = float(e.sum()) + 1e-6; h, w = e.shape
    rows = [float(e[h * k // 3:h * (k + 1) // 3].sum()) / tot for k in range(3)]; cols = [float(e[:, w * k // 3:w * (k + 1) // 3].sum()) / tot for k in range(3)]
    ys, xs = np.mgrid[0:h, 0:w]
    px = cv2.resize(f, (32, 32), interpolation=cv2.INTER_AREA).reshape(-1, 3).astype(np.float32)
    _, lab, cen = cv2.kmeans(px, 3, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 12, 1.0), 2, cv2.KMEANS_PP_CENTERS)
    order = np.argsort(-np.bincount(lab.ravel(), minlength=3))
    return {"detailTopMiddleBottom": [r(v) for v in rows], "detailLeftCentreRight": [r(v) for v in cols], "centreOfDetail": [r(float((xs * e).sum()) / tot / w), r(float((ys * e).sum()) / tot / h)],
            "colours": ["#%02x%02x%02x" % (int(cen[k][2]), int(cen[k][1]), int(cen[k][0])) for k in order], "colourShares": [r(float((lab.ravel() == k).mean())) for k in order]}


# Words that ask the viewer to do something. A match is a phrase found, not a judgement of how well it works.
CTA = r"\b(follow|subscribe|link in bio|comment below|comment|save this|share this|sign up|book a|get in touch|contact us|visit|learn more|try it|download|dm us|message us|segui|seguici|iscriviti|commenta|salva|condividi|scrivici|scrivimi|contattaci|prenota|scopri|richiedi|visita|provalo|scarica)\b"
NUM = r"\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|percent|per cento)\b"


def narrative(segs, dur):
    """The spoken text cut into opening, middle and close by time, with what kind of sentence each is. Rules on words, not understanding."""
    if not segs:
        return None
    import re
    def kind(t):
        return [k for k, ok in (("question", "?" in t), ("number", bool(re.search(NUM, t, re.I))), ("asks the viewer to act", bool(re.search(CTA, t, re.I)))) if ok]
    part = lambda q: "opening" if q["start"] < 3.0 else "close" if q["start"] >= dur * 0.85 else "middle"
    rows = [{"part": part(q), "start": q["start"], "end": q["end"], "text": q["text"], "marks": kind(q["text"])} for q in segs]
    return {"sentences": rows, "seconds": {k: r(sum(x["end"] - x["start"] for x in rows if x["part"] == k)) for k in ("opening", "middle", "close")}, "questions": sum("question" in x["marks"] for x in rows), "sentencesWithNumbers": sum("number" in x["marks"] for x in rows)}


def sound(x, sr=16000):
    if len(x) < sr // 2:
        return None
    hop = sr // 10
    rms = np.sqrt(np.mean(x[: len(x) // hop * hop].reshape(-1, hop) ** 2, axis=1) + 1e-12); db = 20 * np.log10(rms)
    # tempo from the autocorrelation of energy onsets
    h2 = 160; e = np.sqrt(np.mean(x[: len(x) // h2 * h2].reshape(-1, h2) ** 2, axis=1)); on = np.maximum(0, np.diff(e)); on -= on.mean()
    ac = np.correlate(on, on, "full")[len(on) - 1:]; lo, hi = int(100 * 60 / 180), int(100 * 60 / 70)
    bpm = strength = None
    if len(ac) > hi and ac[0] > 0:
        k = lo + int(np.argmax(ac[lo:hi])); bpm = 6000 / k; strength = ac[k] / ac[0]
    return {"meanDb": r(db.mean(), 1), "peakDb": r(db.max(), 1), "silentShare": r((db < -50).mean()), "tempoBpm": r(bpm, 0) if strength and strength > 0.15 else None, "tempoConfidence": r(strength),
            "levels": [{"t": r(i / 2, 1), "db": r(db[i * 5:(i + 1) * 5].mean(), 1)} for i in range(len(db) // 5)]}


def speech(x):
    from faster_whisper import WhisperModel
    m = WhisperModel(os.environ.get("CREATIVE_WHISPER", "small"), device="cpu", compute_type="int8")
    segs, info = m.transcribe(x, beam_size=5, word_timestamps=True, vad_filter=True)
    out = [{"start": r(s.start), "end": r(s.end), "text": s.text.strip(), "words": len(s.words or [])} for s in segs]
    return {"language": info.language, "languageProbability": r(info.language_probability), "segments": out}


def main():
    path, out_dir = sys.argv[1], sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    meta, sm = sample(path); dur = meta["duration"]
    cuts = shots(path) or [(0.0, dur)]
    x = audio(path); snd = sound(x); sp = speech(x) if snd and snd["silentShare"] < 0.98 else None
    shot_rows = []
    with tempfile.TemporaryDirectory() as tmp:
        for i, (a, b) in enumerate(cuts):
            s = [q for q in sm if a <= q["t"] < b] or [min(sm, key=lambda q: abs(q["t"] - a))]
            mid = min(b - 0.05, a + max(0.3, (b - a) * 0.6)); key = os.path.join(out_dir, f"shot{i + 1}.jpg")
            cap = cv2.VideoCapture(path); cap.set(cv2.CAP_PROP_POS_MSEC, max(0, mid) * 1000); ok, f = cap.read(); cap.release()
            comp = composition(f) if ok else None
            if ok:
                cv2.imwrite(key, cv2.resize(f, (270, int(270 * f.shape[0] / f.shape[1])), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 82])
            fc = [q["faces"] for q in s if q["faces"] is not None]
            shot_rows.append({"n": i + 1, "start": r(a), "end": r(b), "seconds": r(b - a), "brightness": r(np.mean([q["luma"] for q in s]) / 255), "saturation": r(np.mean([q["sat"] for q in s]) / 255),
                              "motion": r(np.mean([q["motion"] for q in s[1:]]) if len(s) > 1 else 0), "faces": max(fc) if fc else None, "text": ocr(path, max(0, mid), tmp), "said": " ".join(q["text"] for q in (sp["segments"] if sp else []) if q["start"] < b and q["end"] > a)[:400] or None, "composition": comp, "keyframe": os.path.basename(key) if ok else None})
        hook_text = ocr(path, min(1.6, dur / 2), tmp)
    lens = [q["seconds"] for q in shot_rows]
    words = sum(s["words"] for s in sp["segments"]) if sp else 0
    spoken = sum(s["end"] - s["start"] for s in sp["segments"]) if sp else 0
    hook_say = " ".join(s["text"] for s in sp["segments"] if s["start"] < 3.0) if sp else ""
    import re
    nar = narrative(sp["segments"] if sp else [], dur)
    ctas = [{"t": q["start"], "where": "spoken", "text": q["text"][:160]} for q in (sp["segments"] if sp else []) if re.search(CTA, q["text"], re.I)] + [{"t": q["start"], "where": "on screen", "text": q["text"][:160]} for q in shot_rows if q["text"] and re.search(CTA, q["text"], re.I)]
    observed = {
        "format": {"width": meta["width"], "height": meta["height"], "fps": r(meta["fps"]), "seconds": r(dur), "vertical": meta["height"] > meta["width"]},
        "editing": {"shots": len(lens), "averageShotSeconds": r(np.mean(lens)), "shortestShotSeconds": r(min(lens)), "longestShotSeconds": r(max(lens)), "cutsPer10s": r((len(lens) - 1) / max(dur, 0.1) * 10), "firstCutAt": r(cuts[0][1]) if len(cuts) > 1 else None},
        "hook": {"window": [0, 3], "spoken": hook_say or None, "onScreen": hook_text, "motion": r(np.mean([q["motion"] for q in sm if 0 < q["t"] < 3] or [0]))},
        "shots": shot_rows, "sound": snd,
        # What is shown and said, shot by shot, in order: the sequence of the demonstration as it can be read off the file.
        "sequence": [{"n": q["n"], "start": q["start"], "seconds": q["seconds"], "onScreen": q["text"] or None, "said": q["said"], "motion": q["motion"]} for q in shot_rows],
        "narrative": nar, "callsToAction": sorted(ctas, key=lambda c: c["t"]),
        "ending": {"lastSpoken": sp["segments"][-1]["text"] if sp and sp["segments"] else None, "lastOnScreen": shot_rows[-1]["text"] or None, "lastShotSeconds": shot_rows[-1]["seconds"]},
        "speech": {**sp, "words": words, "wordsPerMinute": r(words / spoken * 60, 0) if spoken > 1 else None, "speechShare": r(spoken / dur)} if sp else None,
        "limits": "Scene changes between nearly identical pictures are not detected; times are accurate to about 0.3 s for soft transitions.",
        "notMeasured": [k for k, v in {"on-screen text (Tesseract is not installed)": hook_text is None, "faces (detector not available)": not meta["faceCheck"]}.items() if v] + ["what the pictures show (objects, people, actions): no picture-reading model is used", "whether the ending delivers what the opening promised: only a candidate is offered, as a hypothesis", "music and sound effects by name"],
    }
    hyp = []
    def h(text, basis, conf): hyp.append({"hypothesis": text, "basis": basis, "confidence": conf})
    e = observed["editing"]
    if e["firstCutAt"] and e["firstCutAt"] <= 3.2: h("The opening changes picture early, which may help hold people past the first seconds.", f"first cut at {e['firstCutAt']} s", "low")
    if e["averageShotSeconds"] <= 2.5: h("Fast cutting carries the pace.", f"average shot {e['averageShotSeconds']} s, {e['cutsPer10s']} cuts per 10 s", "medium")
    elif e["averageShotSeconds"] >= 4 and len(lens) > 1: h("The video relies on what happens inside each shot more than on cutting.", f"average shot {e['averageShotSeconds']} s", "medium")
    if "?" in hook_say or "?" in (hook_text or ""): h("The hook opens a question the viewer wants answered.", f"first 3 s: “{(hook_say or hook_text)[:90]}”", "medium")
    if sp and observed["speech"]["speechShare"] and observed["speech"]["speechShare"] > 0.6: h("Narration carries the story; the pictures illustrate it.", f"speech covers {round(observed['speech']['speechShare'] * 100)}% of the video", "medium")
    if nar and ("?" in hook_say or re.search(NUM, hook_say or "", re.I)):
        later = [x for x in nar["sentences"] if x["start"] >= 3.0 and "number" in x["marks"]]
        if later: h("The answer the opening sets up may come here.", f"first later sentence with a figure, at {later[0]['start']} s: “{later[0]['text'][:90]}”", "low")
    if ctas: h("The video asks the viewer to act." if ctas[0]["t"] > dur * 0.6 else "The request to the viewer comes early.", f"{len(ctas)} phrase(s) found; first at {ctas[0]['t']} s ({ctas[0]['where']})", "medium")
    if snd and snd["tempoBpm"]: h("Regular beat under the video; cuts can be placed on it.", f"tempo about {snd['tempoBpm']:.0f} BPM (confidence {snd['tempoConfidence']})", "low")
    # Structure only: lengths and pace, no words, pictures or music. This is all a new video reuses.
    structure = {"seconds": r(dur, 1), "shots": len(lens), "shotSeconds": lens, "hookSeconds": r(min(4.0, cuts[0][1])), "wordsPerMinute": observed["speech"]["wordsPerMinute"] if sp else None, "tempoBpm": snd["tempoBpm"] if snd else None, "hookIsQuestion": "?" in hook_say or "?" in (hook_text or ""), "narrated": bool(sp and words > 8)}
    json.dump({"observed": observed, "hypotheses": hyp, "structure": structure, "note": "Hypotheses are interpretations of the measurements above, not proof of why a video performed."}, sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main()
