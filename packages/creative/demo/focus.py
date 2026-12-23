#!/usr/bin/env python3
"""Where to look in a stretch of a screen recording (Update 011 §4).

For every stretch it is given, this reads the recording itself and answers by rule, not by a model:
  changed  the area of the screen that changed during the stretch (what the action did)
  control  for a click, the outline of the thing that was pressed (found from its edges around the click point)
  wordPx   how tall the program's words are in the recording, so the camera can come close enough to read them
Nothing is guessed: when no change or no outline is found the answer says null and the scene falls back to the
area the recorder wrote down.

usage: focus.py <recording.mp4>   with a JSON list on stdin: [{ "i": 0, "from": 1.2, "to": 4.0, "at": 2.1, "x": 300, "y": 400 }]
prints: { "wordPx": 11.0, "size": [w, h], "scenes": [{ "i": 0, "changed": [x, y, w, h] | null, "control": [x, y, w, h] | null }] }
"""
import json, statistics, subprocess, sys, tempfile, os
import cv2
import numpy as np


def frame_at(cap, t):
    cap.set(cv2.CAP_PROP_POS_MSEC, max(0.0, t) * 1000.0)
    ok, f = cap.read()
    return f if ok else None


def changed_box(a, b, ignore=None):
    """The bounding box of what differs between two pictures, or None when almost nothing does."""
    if a is None or b is None or a.shape != b.shape:
        return None
    d = cv2.cvtColor(cv2.absdiff(a, b), cv2.COLOR_BGR2GRAY)
    _, m = cv2.threshold(d, 26, 255, cv2.THRESH_BINARY)
    if ignore:  # the pointer itself is not a change of the program
        x, y = ignore
        cv2.rectangle(m, (max(0, int(x) - 28), max(0, int(y) - 28)), (int(x) + 28, int(y) + 28), 0, -1)
    m = cv2.dilate(m, np.ones((9, 9), np.uint8), iterations=2)
    n, _, stats, _ = cv2.connectedComponentsWithStats(m, 8)
    h, w = m.shape
    boxes = [s for s in stats[1:] if s[cv2.CC_STAT_AREA] >= max(300, 0.0004 * w * h)]
    if not boxes:
        return None
    x0 = min(int(s[0]) for s in boxes); y0 = min(int(s[1]) for s in boxes)
    x1 = max(int(s[0] + s[2]) for s in boxes); y1 = max(int(s[1] + s[3]) for s in boxes)
    return [x0, y0, x1 - x0, y1 - y0]


def control_box(img, x, y):
    """The smallest outlined shape that contains the click point: a button, a field, a row."""
    if img is None:
        return None
    h, w = img.shape[:2]
    x0, y0, x1, y1 = max(0, int(x) - 420), max(0, int(y) - 170), min(w, int(x) + 420), min(h, int(y) + 170)
    roi = cv2.cvtColor(img[y0:y1, x0:x1], cv2.COLOR_BGR2GRAY)
    edges = cv2.dilate(cv2.Canny(roi, 40, 120), np.ones((3, 3), np.uint8))
    cs, _ = cv2.findContours(edges, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    best = None
    for c in cs:
        bx, by, bw, bh = cv2.boundingRect(c)
        if bw < 36 or bh < 22 or bw > 800 or bh > 300:
            continue
        if not (bx <= x - x0 <= bx + bw and by <= y - y0 <= by + bh):
            continue
        if best is None or bw * bh < best[2] * best[3]:
            best = (bx, by, bw, bh)
    return [best[0] + x0, best[1] + y0, best[2], best[3]] if best else None


def word_height(img):
    """Median height of the words the program shows, in the recording's own pixels (Tesseract's boxes)."""
    if img is None:
        return None
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "f.png"); cv2.imwrite(p, img)
        try:
            out = subprocess.run(["tesseract", p, "-", "--psm", "11", "tsv"], capture_output=True, text=True, timeout=120).stdout
        except Exception:
            return None
    hs = []
    for ln in out.splitlines()[1:]:
        c = ln.split("\t")
        if len(c) >= 12 and c[11].strip() and len(c[11].strip()) >= 4:
            try:
                if float(c[10]) >= 70 and 6 <= int(c[9]) <= 80:
                    hs.append(int(c[9]))
            except ValueError:
                pass
    return round(statistics.median(hs), 1) if len(hs) >= 6 else None


def main():
    cap = cv2.VideoCapture(sys.argv[1])
    if not cap.isOpened():
        print(json.dumps({"error": "The recording could not be opened."})); return 2
    size = [int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))]
    jobs = json.load(sys.stdin); out = []; wp = None
    for j in jobs:
        a, b = frame_at(cap, j["from"] + 0.05), frame_at(cap, max(j["from"] + 0.1, j["to"] - 0.05))
        click = "at" in j and j.get("x") is not None
        if click:
            before, after = frame_at(cap, j["at"] - 0.2), frame_at(cap, min(j["to"], j["at"] + 1.2))
            out.append({"i": j["i"], "changed": changed_box(before, after, (j["x"], j["y"])), "control": control_box(before, j["x"], j["y"])})
        else:
            out.append({"i": j["i"], "changed": changed_box(a, b), "control": None})
        if wp is None and b is not None:
            wp = word_height(b)
    print(json.dumps({"wordPx": wp, "size": size, "scenes": out}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
