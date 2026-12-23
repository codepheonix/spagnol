#!/usr/bin/env python3
"""Looks at a finished video the way a phone shows it (Update 011 §9).

It measures the rendered file itself, not the script or the storyboard:
  words     how tall the words on screen are (Tesseract's boxes on sampled frames), and what share is too small
  stillness the longest stretch in which the picture does not change
  emptiness how much of the area a phone leaves free is flat background
  silence   the longest pause in the sound
The limits are fixed here and carry a version, so two runs can be compared. Nothing is scored by a model.

usage: look.py <video.mp4>        prints one JSON object
"""
import json, os, re, statistics, subprocess, sys, tempfile
import cv2
import numpy as np

RULES = {
    "version": "look-1",
    # What is measured is the box round each word (from its lowest to its highest letter), not the font size: a 30 px font
    # gives boxes of about 16 to 22 px. 30 px on a 1080-wide frame is about 11 px on a phone held upright, the usual
    # floor for text meant to be read. So a word whose box is under 20 px counts as too small.
    "smallWordPx": 20, "maxSmallShare": 0.15, "minTenthPercentilePx": 17,
    "maxStillSeconds": 5.0, "maxEmptyShare": 0.82, "maxSilenceSeconds": 2.5,
    "safe": [150, 1560],
}
FF = os.environ.get("FFMPEG_PATH") or "ffmpeg"


def ocr_heights(img):
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "f.png"); cv2.imwrite(p, img)
        try:
            out = subprocess.run(["tesseract", p, "-", "--psm", "11", "tsv"], capture_output=True, text=True, timeout=90).stdout
        except Exception:
            return None
    hs = []
    for ln in out.splitlines()[1:]:
        c = ln.split("\t")
        if len(c) >= 12 and len(c[11].strip()) >= 3 and re.search(r"[A-Za-zÀ-ÿ]{3}", c[11]):
            try:
                if float(c[10]) >= 60 and 5 <= int(c[9]) <= 300:
                    hs.append(int(c[9]))
            except ValueError:
                pass
    return hs


def silence(path):
    try:
        err = subprocess.run([FF, "-hide_banner", "-nostats", "-i", path, "-af", "silencedetect=noise=-38dB:d=1.0", "-f", "null", "-"], capture_output=True, text=True, timeout=300).stderr
    except Exception:
        return None
    ds = [float(x) for x in re.findall(r"silence_duration: ([0-9.]+)", err)]
    return {"longest": round(max(ds), 2) if ds else 0.0, "total": round(sum(ds), 2)}


def main():
    path = sys.argv[1]
    cap = cv2.VideoCapture(path)
    if not cap.isOpened():
        print(json.dumps({"error": "The video could not be opened."})); return 2
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)); dur = n / fps
    w, h = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    k = 1080.0 / w                                  # everything is reported on a 1080-wide frame
    y0, y1 = int(RULES["safe"][0] / k), int(RULES["safe"][1] / k)
    every_ocr = max(2.0, dur / 30.0)                # at most about thirty frames are read
    prev = None; still = 0.0; longest_still = 0.0; still_at = 0.0; run_start = 0.0
    empties = []; heights = []; frames_read = 0; small_frames = []
    t = 0.5; next_ocr = 0.5
    while t < dur - 0.2:
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000.0); ok, f = cap.read()
        if not ok:
            break
        g = cv2.cvtColor(cv2.resize(f, (270, int(270 * h / w))), cv2.COLOR_BGR2GRAY)
        band = g[int(y0 * 270 / w):int(1300 / k * 270 / w), :]     # above the subtitles, which always move
        if prev is not None:
            if float(np.mean(cv2.absdiff(band, prev))) < 0.35:
                still += 1.0
                if still > longest_still:
                    longest_still = still; still_at = run_start
            else:
                still = 0.0; run_start = t
        prev = band
        # flat background: neither edges nor a colour different from the frame's most common one
        safe = cv2.cvtColor(f[y0:y1, :], cv2.COLOR_BGR2GRAY)
        mode = int(np.bincount(safe.ravel(), minlength=256).argmax())
        flat = (cv2.absdiff(safe, np.full_like(safe, mode)) < 14) & (cv2.dilate(cv2.Canny(safe, 30, 90), np.ones((25, 25), np.uint8)) == 0)
        empties.append(float(flat.mean()))
        if t >= next_ocr:
            hs = ocr_heights(f)
            if hs:
                frames_read += 1; hk = [x * k for x in hs]; heights += hk
                if sum(1 for x in hk if x < RULES["smallWordPx"]) / len(hk) > 0.5:
                    small_frames.append(round(t, 1))
            next_ocr += every_ocr
        t += 1.0
    sil = silence(path)
    small = sum(1 for x in heights if x < RULES["smallWordPx"]) / len(heights) if heights else None
    p10 = float(np.percentile(heights, 10)) if heights else None
    m = {
        "seconds": round(dur, 1), "framesRead": frames_read, "wordsRead": len(heights),
        "medianWordPx": round(statistics.median(heights), 1) if heights else None, "tenthPercentileWordPx": round(p10, 1) if p10 is not None else None,
        "smallWordShare": round(small, 3) if small is not None else None, "mostlySmallAt": small_frames[:8],
        "longestStillSeconds": round(longest_still, 1), "stillFrom": round(still_at, 1),
        "emptyShare": round(statistics.median(empties), 3) if empties else None,
        "longestSilenceSeconds": sil["longest"] if sil else None, "silenceSeconds": sil["total"] if sil else None,
    }
    v = {
        "readable": None if small is None else bool(small <= RULES["maxSmallShare"] and p10 >= RULES["minTenthPercentilePx"]),
        "moving": bool(longest_still <= RULES["maxStillSeconds"]),
        "filled": None if not empties else bool(m["emptyShare"] <= RULES["maxEmptyShare"]),
        "paced": None if sil is None else bool(sil["longest"] <= RULES["maxSilenceSeconds"]),
    }
    print(json.dumps({"rules": RULES, "measured": m, "verdicts": v}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
