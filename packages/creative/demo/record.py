"""
Records a real program on a virtual screen while a written procedure operates it, and keeps a log of every
action with its time and place. The log is the proof of what was demonstrated: scripts may only describe
steps that are in it.

  python record.py procedure.json out_dir

A procedure names the program to start, the size of the screen, and the steps. Steps find their targets by the
words on screen (read with Tesseract), so a step says "press the button that says Download", not a position.
Nothing here types a secret, and procedures use invented documents only.
"""
import json, os, re, shutil, subprocess, sys, tempfile, threading, time

FF = os.environ.get("CREATIVE_FFMPEG", shutil.which("ffmpeg") or "ffmpeg")
DISPLAY = os.environ.get("DEMO_DISPLAY", ":77")
ENV = {**os.environ, "DISPLAY": DISPLAY}


def sh(*a, **k):
    return subprocess.run(a, env=ENV, capture_output=True, text=True, **k)


def grab(path):
    sh(FF, "-y", "-loglevel", "error", "-f", "x11grab", "-draw_mouse", "0", "-i", DISPLAY, "-frames:v", "1", path)
    return path


def words(region=None, scale=1.0, light=False):
    """Every word on screen with its box. region = (x, y, w, h) limits where to look."""
    with tempfile.TemporaryDirectory() as d:
        png = grab(os.path.join(d, "s.png")); src = png
        if region or scale != 1.0 or light:
            x, y, w, h = region or (0, 0, 0, 0); src = os.path.join(d, "c.png")
            # light=True reads pale text on a coloured button: keep only near-white, then invert
            vf = (f"crop={w}:{h}:{x}:{y}," if region else "") + f"scale=iw*{scale}:ih*{scale}:flags=lanczos" + (",format=gray,lut=y='if(gt(val,225),0,255)'" if light else "")
            sh(FF, "-y", "-loglevel", "error", "-i", png, "-vf", vf, src)
        out = sh("tesseract", src, "-", "--psm", "11", "tsv").stdout
    ox, oy = (region[0], region[1]) if region else (0, 0); rows = []
    for line in out.splitlines()[1:]:
        p = line.split("\t")
        if len(p) < 12 or not p[11].strip() or float(p[10] or -1) < 30: continue
        rows.append({"text": p[11].strip(), "x": ox + int(p[6]) / scale, "y": oy + int(p[7]) / scale, "w": int(p[8]) / scale, "h": int(p[9]) / scale, "line": (p[2], p[3], p[4])})
    return rows


def buttons():
    """Words written on coloured buttons, which the page reader misses: each coloured shape is read by itself."""
    import cv2, numpy as np
    with tempfile.TemporaryDirectory() as d:
        img = cv2.imread(grab(os.path.join(d, "s.png"))); hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
        mask = ((hsv[..., 1] > 90) & (hsv[..., 2] > 110)).astype("uint8") * 255
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
        found = []
        for k, c in enumerate(cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]):
            x, y, w, h = cv2.boundingRect(c)
            if w < 60 or h < 26 or h > 120: continue
            pad = int(h * 0.3); crop = img[y + 3:y + h - 3, x + pad:x + w - pad].astype("int32")
            if crop.size == 0: continue
            med = np.median(crop.reshape(-1, 3), axis=0); dist = np.clip(np.abs(crop - med).sum(axis=2), 0, 255).astype("uint8")
            f = os.path.join(d, f"b{k}.png"); cv2.imwrite(f, cv2.resize(255 - dist, None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC))
            text = sh("tesseract", f, "-", "--psm", "7").stdout.strip()
            if text: found.append({"text": text, "box": [x, y, w, h]})
    return found


norm = lambda s: re.sub(r"[^a-z0-9àèéìòù]+", "", s.lower())


def find(phrase, nth=0, region=None):
    """The box of a phrase on screen, or None. Words must follow each other on one line."""
    want = [norm(w) for w in phrase.split() if norm(w)]
    for scale, light in ((1.0, False), (2.0, False), (2.0, True)):
        ws = words(region, scale, light); hits = []
        for i in range(len(ws)):
            if norm(ws[i]["text"]) != want[0] and not (len(want) == 1 and want[0] in norm(ws[i]["text"])): continue
            ok, j = True, i
            for k in range(1, len(want)):
                j += 1
                if j >= len(ws) or norm(ws[j]["text"]) != want[k] or abs(ws[j]["y"] - ws[i]["y"]) > ws[i]["h"]: ok = False; break
            if ok:
                a, b = ws[i], ws[j]; hits.append([a["x"], min(a["y"], b["y"]), b["x"] + b["w"] - a["x"], max(a["h"], b["h"])])
        if len(hits) > nth: return [round(v) for v in hits[nth]]
    hits = [b["box"] for b in buttons() if norm(phrase) in norm(b["text"])]
    return hits[nth] if len(hits) > nth else None


class Recorder:
    def __init__(self, proc, out):
        self.p, self.out, self.log, self.t0, self.n = proc, out, [], None, 0
        os.makedirs(out, exist_ok=True)

    def now(self): return round(time.time() - self.t0, 2) if self.t0 else 0.0

    def start_screen(self):
        w, h = self.p["screen"]
        sh("pkill", "-f", f"Xvfb {DISPLAY}"); time.sleep(0.5)
        subprocess.Popen(["Xvfb", DISPLAY, "-screen", "0", f"{w}x{h}x24", "-nolisten", "tcp", "-ac"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.5)
        if shutil.which("xsetroot"): sh("xsetroot", "-solid", self.p.get("desktop", "#e9e9ec"))

    def launch(self, cmd, env=None, wait=0):
        e = {**ENV, **(env or {})}
        self.app = subprocess.Popen(cmd, env=e, stdout=open(os.path.join(self.out, "app.log"), "a"), stderr=subprocess.STDOUT, shell=isinstance(cmd, str), start_new_session=True)
        time.sleep(wait)

    def fit(self, name):
        w, h = self.p["screen"]; x, y, w, h = self.p.get("window_rect") or [0, 0, w, h]   # the program's place on the screen; the whole screen unless said
        for _ in range(40):
            ids = sh("xdotool", "search", "--name", name).stdout.split()
            if ids:
                sh("xdotool", "windowmove", ids[-1], str(x), str(y), "windowsize", ids[-1], str(w), str(h)); return True
            time.sleep(1)
        return False

    def start_video(self):
        w, h = self.p["screen"]; self.video = os.path.join(self.out, "recording.mp4")
        self.ff = subprocess.Popen([FF, "-y", "-hide_banner", "-loglevel", "error", "-progress", "pipe:1", "-f", "x11grab", "-draw_mouse", "1", "-framerate", str(self.p.get("fps", 12)), "-video_size", f"{w}x{h}", "-i", DISPLAY,
                                    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-pix_fmt", "yuv420p", self.video], env=ENV, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        def watch():   # the first progress line ties the video's clock to the wall clock
            for line in self.ff.stdout:
                if line.startswith("out_time_us=") and self.t0 is None and line.split("=")[1].strip().isdigit() and int(line.split("=")[1]) > 0:
                    self.t0 = time.time() - int(line.split("=")[1]) / 1e6
        threading.Thread(target=watch, daemon=True).start()
        for _ in range(100):
            if self.t0: break
            time.sleep(0.1)
        if not self.t0: self.t0 = time.time()

    def stop_video(self):
        try: self.ff.stdin.write("q"); self.ff.stdin.flush()
        except Exception: pass
        self.ff.wait(timeout=30)

    def move(self, x, y, secs=0.6):
        cur = sh("xdotool", "getmouselocation").stdout; m = re.search(r"x:(\d+) y:(\d+)", cur); cx, cy = (int(m[1]), int(m[2])) if m else (x, y)
        steps = max(4, int(secs * 30))
        for i in range(1, steps + 1):
            k = i / steps; k = k * k * (3 - 2 * k)
            sh("xdotool", "mousemove", str(round(cx + (x - cx) * k)), str(round(cy + (y - cy) * k))); time.sleep(secs / steps)

    def add(self, action, label, t0, **more):
        if not self.t0: return None   # getting to the starting point is not part of the recording
        self.n += 1; row = {"n": self.n, "t0": t0, "t1": self.now(), "action": action, "label": label, **more, **({"teach": True} if getattr(self, "teach", False) else {})}; self.log.append(row); print(json.dumps(row), flush=True); return row

    def wait_text(self, text, timeout=180, region=None, gone=False):
        end = time.time() + timeout
        while time.time() < end:
            box = find(text, region=region)
            if (box is None) == gone: return box or True
            time.sleep(0.7)
        raise RuntimeError(f"Waited {timeout} s for {'no ' if gone else ''}“{text}” on screen.")

    def wait_still(self, region=None, quiet=4.0, timeout=600):
        """Waits until that part of the screen has stopped changing for `quiet` seconds (an answer has finished)."""
        import hashlib
        end, last, since = time.time() + timeout, None, time.time()
        with tempfile.TemporaryDirectory() as d:
            while time.time() < end:
                f = grab(os.path.join(d, "s.png")); g = os.path.join(d, "c.png")
                if region: sh(FF, "-y", "-loglevel", "error", "-i", f, "-vf", "crop={2}:{3}:{0}:{1}".format(*region), g)
                h = hashlib.md5(open(g if region else f, "rb").read()).hexdigest()
                if h != last: last, since = h, time.time()
                elif time.time() - since >= quiet: return True
                time.sleep(0.8)
        raise RuntimeError(f"The screen kept changing for {timeout} s.")

    def run(self, s):
        self.teach = bool(s.get("teach"))
        k, t0 = s["do"], self.now() if self.t0 else 0
        if k == "wait_text": self.wait_text(s["text"], s.get("timeout", 180), s.get("region"), s.get("gone", False)); return
        if k == "wait": time.sleep(s["seconds"]); return
        if k == "click":
            box = s.get("box") or self.wait_text(s["text"], s.get("timeout", 60), s.get("region")) if "text" in s or "box" in s else None
            if s.get("nth"): box = find(s["text"], s["nth"], s.get("region"))
            x, y = s.get("at") or (box[0] + box[2] / 2 + s.get("dx", 0), box[1] + box[3] / 2 + s.get("dy", 0))
            self.move(round(x), round(y)); time.sleep(0.25); tc = self.now(); sh("xdotool", "click", "1"); time.sleep(s.get("after", 1.0))
            self.add("click", s.get("label") or f"Click “{s.get('text', '')}”", t0, at=tc, x=round(x), y=round(y), rect=s.get("rect") or (box and [box[0] - 26, box[1] - 18, box[2] + 52, box[3] + 36]), **({"note": s["note"]} if s.get("note") else {})); return
        if k == "type":
            sh("xdotool", "type", "--delay", str(s.get("delay", 45)), s["text"]); time.sleep(s.get("after", 0.6))
            self.add("type", s.get("label") or f"Type “{s['text']}”", t0, text=s["text"], rect=s.get("rect"), **({"note": s["note"]} if s.get("note") else {})); return
        if k == "key":
            sh("xdotool", "key", s["key"]); time.sleep(s.get("after", 0.8))
            self.add("key", s.get("label") or f"Press {s['key']}", t0, key=s["key"], rect=s.get("rect")); return
        if k == "show":   # nothing is pressed: something worth looking at is on screen for a while
            if "until" in s: self.wait_text(s["until"], s.get("timeout", 300), s.get("region"))
            if "until_still" in s: self.wait_still(s.get("still_region"), s["until_still"], s.get("timeout", 600))
            if "until_gone" in s: self.wait_text(s["until_gone"], s.get("timeout", 300), s.get("region"), gone=True)
            time.sleep(s.get("seconds", 1.5)); box = find(s["find"], region=s.get("region")) if s.get("find") else None
            self.add("show", s["label"], t0, rect=s.get("rect") or (box and [box[0] - 30, box[1] - 20, box[2] + 60, box[3] + 40]), **({"note": s["note"]} if s.get("note") else {}), **({"read": " ".join(w["text"] for w in words(s["read"]))[:900]} if s.get("read") else {})); return
        if k == "scroll":   # the wheel, with the pointer over the thing that scrolls
            x, y = s["at"]; self.move(x, y); time.sleep(0.3)
            for _ in range(int(s.get("clicks", 3))): sh("xdotool", "click", "5" if s.get("down", True) else "4"); time.sleep(0.25)
            time.sleep(s.get("after", 0.8)); self.add("scroll", s["label"], t0, rect=s.get("rect")); return
        if k == "shell":   # a command beside the program (cutting the network, a connection test); its result is kept
            r = subprocess.run(s["cmd"], shell=True, capture_output=True, text=True, timeout=s.get("timeout", 60)); time.sleep(s.get("after", 0.5))
            self.add("check" if s.get("check") else "system", s["label"], t0, result=(r.stdout + r.stderr).strip()[-300:], code=r.returncode, **({"note": s["note"]} if s.get("note") else {})); return
        raise ValueError(f"Unknown step: {k}")


def main():
    proc = json.load(open(sys.argv[1])); out = sys.argv[2]; r = Recorder(proc, out)
    r.start_screen()
    for pre in proc.get("before", []): subprocess.run(pre, shell=True, env=ENV)
    r.launch(proc["launch"], proc.get("env"), proc.get("launch_wait", 8))
    if proc.get("window") and not r.fit(proc["window"]): raise SystemExit("The program's window did not appear.")
    for s in proc.get("prepare", []): r.run(s)     # not recorded: getting to the starting point
    r.start_video(); time.sleep(1.0); err = None
    try:
        for s in proc["steps"]: r.run(s)
        time.sleep(proc.get("tail", 1.5))
    except Exception as e:
        err = str(e); grab(os.path.join(out, "failed.png"))
    r.stop_video()
    for post in proc.get("after", []): subprocess.run(post, shell=True, env=ENV)
    # A rule (a command), not a model, compares the result with what was expected: it prints rows of {label, want, got, ok}.
    checks = None
    if proc.get("checks"):
        c = subprocess.run(proc["checks"], shell=True, capture_output=True, text=True, timeout=120, env=ENV)
        try: checks = json.loads(c.stdout)
        except Exception: err = err or f"The check command did not print rows: {(c.stdout + c.stderr)[-200:]}"
    json.dump({"program": proc.get("program"), "version": proc.get("version"), "system": proc.get("system"), "screen": proc["screen"], "recordedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "synthetic": proc.get("synthetic", "Invented documents and data only."), "notes": proc.get("notes", []), **({"checks": checks} if checks else {}), **{k: proc[k] for k in ("limits", "needs", "untested") if proc.get(k)}, **({"sources": proc["sources"]} if proc.get("sources") else {}), "error": err, "steps": r.log}, open(os.path.join(out, "steps.json"), "w"), indent=1, ensure_ascii=False)
    if not proc.get("keep_running"): sh("pkill", "-f", proc.get("kill", "Jan-Desktop"))
    print("ERROR " + err if err else "done", flush=True); sys.exit(1 if err else 0)


if __name__ == "__main__":
    main()
