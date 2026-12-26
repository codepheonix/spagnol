"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api";
import { CopyButton } from "./CopyButton";

/** The run waits for an assistant: a connected one takes the task by itself; any chat can be used by copying and pasting. */
export function AssistantWriter({ campaignId, task, step }: { campaignId: string; task: { id: string; about: string; text: string } | null; step: string }) {
  const router = useRouter(), [answer, setAnswer] = useState(""), [from, setFrom] = useState("ChatGPT"), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  if (!task) return <div className="msg" role="status">{step}</div>;
  const send = async () => { setBusy(true); setErr(null); try { await api(`/api/campaigns/${campaignId}/assistant`, { method: "POST", json: { taskId: task.id, answer, from } }); setAnswer(""); router.refresh(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  return (
    <section className="card" style={{ marginTop: 12 }} aria-labelledby="aw-title">
      <h2 id="aw-title" style={{ marginTop: 0 }}>Waiting for your assistant: {task.about}</h2>
      <p><b>Connected Claude or ChatGPT:</b> tell it “Continue my iGerald writing”. It takes this task and the following ones by itself.</p>
      <p style={{ marginBottom: 6 }}><b>Any other chat</b> (works with every subscription):</p>
      <ol className="steps">
        <li>Copy the task. <CopyButton text={task.text} label="Copy the task" /></li>
        <li>Paste it into your chat and send it.</li>
        <li>Copy the whole answer and paste it here:</li>
      </ol>
      <label htmlFor="aw-from">Which chat</label>
      <select id="aw-from" value={from} onChange={(e) => setFrom(e.target.value)}>{["ChatGPT", "Claude", "Gemini", "another assistant"].map((x) => <option key={x}>{x}</option>)}</select>
      <label htmlFor="aw-answer">Its answer</label>
      <textarea id="aw-answer" rows={7} value={answer} maxLength={60000} onChange={(e) => setAnswer(e.target.value)} placeholder='{ "…": "…" }' />
      {err && <div className="msg err" role="alert">{err}</div>}
      <div className="actions"><button className="primary" disabled={busy || answer.trim().length < 2} onClick={() => void send()}>{busy ? "Checking…" : "Hand in"}</button></div>
      <p className="small muted">The task contains your business knowledge from the Content brain. The texts pass the same checks as any others, and may come back once for a correction.</p>
    </section>
  );
}
