/**
 * Joins video clips into one MP4 with FFmpeg (the static binary from `ffmpeg-static`).
 * Each clip is brought to the same size, frame rate and audio format first (a clip without sound
 * gets silence), so the join itself is a plain copy. Runs in a temporary folder that is removed after.
 */
import type * as ChildProcess from "node:child_process";
import type * as Fs from "node:fs";
import type * as FsP from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

// Loaded at run time so the bundler does not trace the whole project from a computed path.
const cp = () => process.getBuiltinModule("node:child_process") as typeof ChildProcess;
const fs = () => process.getBuiltinModule("node:fs") as typeof Fs;
const fsp = () => process.getBuiltinModule("node:fs/promises") as typeof FsP;
const execFile: typeof ChildProcess.execFile = ((...a: unknown[]) => (cp().execFile as (...x: unknown[]) => unknown)(...a)) as typeof ChildProcess.execFile;

let resolved: string | null = null;
/**
 * Finds the ffmpeg-static binary without a static import, so the build does not copy 80 MB into
 * every page; next.config adds it to the job runner only. Looks in the pnpm store above the current
 * folder, then asks Node to resolve the package.
 */
export async function loadFfmpeg(): Promise<string> {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  if (resolved) return resolved;
  const { existsSync, readdirSync } = fs();
  for (let dir = process.cwd(), i = 0; i < 6; i++, dir = path.dirname(dir)) {
    const store = path.join(dir, "node_modules", ".pnpm");
    if (!existsSync(store)) continue;
    for (const entry of readdirSync(store)) {
      if (!entry.startsWith("ffmpeg-static@")) continue;
      const bin = path.join(store, entry, "node_modules", "ffmpeg-static", "ffmpeg");
      if (existsSync(bin)) return (resolved = bin);
    }
  }
  const name = "ffmpeg-static";
  const mod = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ name).catch(() => null)) as { default?: string | null } | null;
  if (mod?.default && existsSync(mod.default)) return (resolved = mod.default);
  throw new Error("FFmpeg is not available on this server.");
}
function ffmpegPath(): string {
  if (!resolved && !process.env.FFMPEG_PATH) throw new Error("FFmpeg was not loaded.");
  return process.env.FFMPEG_PATH ?? resolved!;
}

export function run(args: string[], timeoutMs = 150_000, cwd?: string): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(ffmpegPath(), args, { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, ...(cwd ? { cwd } : {}) }, (err, stdout, stderr) => {
      if (err) reject(new Error(`FFmpeg failed: ${String(stderr).split("\n").filter(Boolean).slice(-3).join(" ").slice(0, 400) || err.message}`));
      else resolve({ stdout: String(stdout), stderr: String(stderr) });
    });
  });
}

export async function hasAudio(file: string): Promise<boolean> {
  // `ffmpeg -i` with no output exits with an error but prints the stream list.
  const stderr = await new Promise<string>((resolve) => execFile(ffmpegPath(), ["-hide_banner", "-i", file], { timeout: 30_000 }, (_e, _o, se) => resolve(String(se))));
  return /Stream #\d+:\d+.*Audio:/.test(stderr);
}

export async function joinClips(clips: Buffer[], size: { width: number; height: number }): Promise<Buffer> {
  if (!clips.length) throw new Error("No clips to join.");
  await loadFfmpeg();
  const { mkdtemp, readFile, rm, writeFile } = fsp();
  const dir = await mkdtemp(path.join(tmpdir(), "igerald-join-"));
  try {
    const { width: W, height: H } = size;
    const parts: string[] = [];
    for (let i = 0; i < clips.length; i++) {
      const src = path.join(dir, `in${i}.mp4`);
      const out = path.join(dir, `n${i}.mp4`);
      await writeFile(src, clips[i]!);
      const audio = await hasAudio(src);
      const v = `[0:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,fps=30,setsar=1,format=yuv420p[v]`;
      await run([
        "-hide_banner", "-loglevel", "error", "-y", "-i", src,
        ...(audio ? [] : ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo"]),
        "-filter_complex", v, "-map", "[v]", "-map", audio ? "0:a:0" : "1:a:0",
        ...(audio ? [] : ["-shortest"]),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2",
        out,
      ]);
      parts.push(out);
    }
    const list = path.join(dir, "list.txt");
    await writeFile(list, parts.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"));
    const final = path.join(dir, "final.mp4");
    await run(["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", final]);
    return await readFile(final);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

let checked: { ok: boolean; version: string | null; error: string | null } | null = null;
/** Whether FFmpeg starts on this server (checked once per instance). Used by the job runner and System health. */
export async function ffmpegStatus(): Promise<{ ok: boolean; version: string | null; error: string | null }> {
  if (checked) return checked;
  try {
    await loadFfmpeg();
    const { stdout } = await run(["-hide_banner", "-version"], 15_000);
    checked = { ok: true, version: stdout.split("\n")[0]?.replace(/^ffmpeg version\s+/, "").split(" ")[0] ?? null, error: null };
  } catch (err) {
    checked = { ok: false, version: null, error: (err as Error).message.slice(0, 200) };
  }
  return checked;
}
