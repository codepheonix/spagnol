#!/usr/bin/env python3
"""A small, real agent with a page that shows what it does, made to be recorded for a lesson.

A model served on this machine (any OpenAI-compatible address) gets a task and three tools that work only inside one
folder: list_files, read_file, write_file. It decides each step itself; the loop runs what it asks for and gives the result
back. Nothing is scripted: the page shows the model's own choices as they happen, and a rule checks the result afterwards.

usage: agent_demo.py <folder> <task file> [--llm http://127.0.0.1:11435/v1] [--model name] [--port 8765] [--check check.json]
The page is at http://127.0.0.1:<port>/ ; the agent starts when "Start the agent" is clicked there.
"""
import json, os, sys, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

args = sys.argv[1:]
def opt(name, default):
    return args[args.index(name) + 1] if name in args else default
FOLDER, TASK = os.path.abspath(args[0]), open(args[1], encoding="utf-8").read().strip()
LLM, MODEL, PORT, CHECK = opt("--llm", "http://127.0.0.1:11435/v1").rstrip("/"), opt("--model", ""), int(opt("--port", "8765")), opt("--check", "")
LANG = opt("--lang", "en")
HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = {"list_files": "list_files() gives the names of the files in the folder",
         "read_file": "read_file(name) gives the text of one file",
         "write_file": "write_file(name, text) saves a new text file in the folder"}
SYSTEM = ("You are an assistant that works with tools. You cannot see any file until a tool shows it to you. Work in small steps.\n"
          "Tools: " + "; ".join(TOOLS.values()) + ".\n"
          'Reply with ONE JSON object and nothing else. To use a tool: {"tool":"list_files"} or {"tool":"read_file","name":"<file>"} or '
          '{"tool":"write_file","name":"<file>","text":"<the whole text>"}. When the task is finished: {"answer":"<one or two sentences saying what you did and what you found>"}.')
SCHEMA = {"type": "object", "properties": {"tool": {"type": "string", "enum": list(TOOLS)}, "name": {"type": "string"}, "text": {"type": "string"}, "answer": {"type": "string"}}}

state = {"status": "ready", "task": TASK, "events": [], "files": [], "answer": None, "check": None, "seconds": None, "model": MODEL, "lang": LANG}
lock = threading.Lock()
def files():
    return [{"name": n, "bytes": os.path.getsize(os.path.join(FOLDER, n)), "new": n in state.get("written", [])} for n in sorted(os.listdir(FOLDER)) if os.path.isfile(os.path.join(FOLDER, n))]
def push(kind, **more):
    with lock: state["events"].append({"t": round(time.time() - state["t0"], 1), "kind": kind, **more}); state["files"] = files()

def run_tool(call):
    name = os.path.basename(str(call.get("name", "")))
    if call.get("tool") == "list_files": return "\n".join(f["name"] for f in files()) or "(the folder is empty)"
    if call.get("tool") == "read_file":
        p = os.path.join(FOLDER, name)
        return open(p, encoding="utf-8").read()[:4000] if name and os.path.isfile(p) else f"There is no file called {call.get('name')}."
    if call.get("tool") == "write_file":
        if not name or not name.lower().endswith((".txt", ".md", ".csv")): return "Refused: give a file name ending in .txt, .md or .csv."
        if os.path.exists(os.path.join(FOLDER, name)): return "Refused: that file already exists. This agent may not overwrite files."
        text = str(call.get("text", ""))[:6000]
        open(os.path.join(FOLDER, name), "w", encoding="utf-8").write(text); state.setdefault("written", []).append(name)
        return f"Saved {name} ({len(text)} characters)."
    return "Unknown tool."

def ask(msgs):
    body = {"messages": msgs, "max_tokens": 500, "temperature": 0, "seed": 7, "response_format": {"type": "json_object", "schema": SCHEMA}, **({"model": MODEL} if MODEL else {})}
    req = urllib.request.Request(LLM + "/chat/completions", data=json.dumps(body).encode(), headers={"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=600) as r: return json.loads(r.read())["choices"][0]["message"]["content"]

def agent():
    state.update(status="working", t0=time.time(), events=[], answer=None, check=None, written=[]); state["files"] = files()
    msgs = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": TASK}]
    try:
        for turn in range(8):
            push("thinking")
            text = ask(msgs); msgs.append({"role": "assistant", "content": text})
            try: call = json.loads(text)
            except Exception: push("error", text="The model's reply was not valid JSON."); msgs.append({"role": "user", "content": "Reply with one JSON object only."}); continue
            if call.get("answer"): state["answer"] = str(call["answer"])[:600]; push("answer", text=state["answer"]); break
            if call.get("tool") in TOOLS:
                out = run_tool(call)
                push("tool", tool=call["tool"], name=os.path.basename(str(call.get("name", ""))) or None, wrote=(str(call.get("text", ""))[:900] if call["tool"] == "write_file" else None), result=out[:900])
                msgs.append({"role": "user", "content": f"Result of {call['tool']}:\n{out}"}); continue
            push("error", text="The model asked for something that is not a tool."); msgs.append({"role": "user", "content": "Use one of the tools, or give the answer."})
        else: push("error", text="Stopped after 8 steps without an answer.")
    except Exception as e: push("error", text=f"The model did not answer: {e}")
    state["seconds"] = round(time.time() - state["t0"], 1)
    if CHECK:   # a rule, not a model, says whether the result is right
        rule = json.load(open(CHECK, encoding="utf-8")); rows = []
        for r in rule["rows"]:
            where = state["answer"] or "" if r["in"] == "answer" else (open(os.path.join(FOLDER, r["in"]), encoding="utf-8").read() if os.path.isfile(os.path.join(FOLDER, r["in"])) else "")
            if r.get("numbers"):   # amounts are compared as numbers: 860.5 is 860.50
                found = {round(float(n.replace(",", ".")), 2) for n in __import__("re").findall(r"\d+(?:[.,]\d+)?", where)}
                got = [f"{n:.2f}" for n in r["numbers"] if round(float(n), 2) in found]; bad = []
                rows.append({"label": r["label"], "want": ", ".join(f"{n:.2f}" for n in r["numbers"]), "got": ", ".join(got) or "nothing found", "ok": len(got) == len(r["numbers"])}); continue
            got = [w for w in r["want"] if w.lower() in where.lower()]; bad = [w for w in r.get("not", []) if w.lower() in where.lower()]
            rows.append({"label": r["label"], "want": ", ".join(r["want"]) + (" (and not: " + ", ".join(r["not"]) + ")" if r.get("not") else ""), "got": (", ".join(got) or "nothing found") + (" + wrongly: " + ", ".join(bad) if bad else ""), "ok": len(got) == len(r["want"]) and not bad})
        state["check"] = rows
    state["status"] = "done"; state["files"] = files()

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, body, kind="application/json"):
        b = body if isinstance(body, bytes) else body.encode(); self.send_response(code); self.send_header("content-type", kind + "; charset=utf-8"); self.send_header("cache-control", "no-store"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.path == "/": return self.send(200, open(os.path.join(HERE, "page.html"), "rb").read(), "text/html")
        if self.path == "/state":
            with lock: return self.send(200, json.dumps({**{k: v for k, v in state.items() if k not in ("t0", "written")}, "files": files()}))
        self.send(404, "{}")
    def do_POST(self):
        if self.path == "/start" and state["status"] != "working": threading.Thread(target=agent, daemon=True).start(); return self.send(200, "{}")
        self.send(409, "{}")

if __name__ == "__main__":
    state["t0"] = time.time(); state["files"] = files()
    print(f"agent page: http://127.0.0.1:{PORT}/  folder: {FOLDER}  model server: {LLM}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
