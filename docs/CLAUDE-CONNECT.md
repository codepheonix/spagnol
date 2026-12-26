# Connecting Claude to iGerald

Claude (or any assistant that speaks the Model Context Protocol over HTTP) can ask iGerald to research,
create content, show previews, and, when you allow it, approve, schedule, publish, cancel and read results.
It does this with a **key** that you create. A key:

- works in **one workspace** only, and only for the things you tick;
- starts in **rehearsal**: scheduling and publishing run every check and send nothing;
- has its own monthly spending allowance (0 by default: only models that cost nothing per use);
- expires (90 days by default) and can be **revoked at any moment**;
- can **never approve a piece that speaks about the law**. A person does that in the Approval Centre;
- leaves a **history**: every call, with its outcome, listed under the key.

Status on 23 December 2026: built and tested on the test installation with a stand-in assistant
(`docs/test-evidence/2026-12-23-update-009.md`). **Not yet used from a real Claude or ChatGPT.**

## The easy way: connect by signing in (Update 017)

Address: `https://<your iGerald address>/api/mcp` (Settings → Claude and other assistants shows it with a Copy button).

- **Claude:** add a custom connector with this address; sign-in method OAuth. iGerald opens: choose the workspace, press Allow.
- **ChatGPT:** chatgpt.com → Plugins → + → Add custom MCP server; authentication OAuth. OpenAI decides which plans may do this.
  On 26 December 2026 its help pages named Business, Enterprise and Edu for tools that write.
- **Any plan, any chat:** on Generate choose "My Claude or ChatGPT", then copy the task and paste the answer.

Then say: "Make a LinkedIn post in English and Italian about private AI for small shops, with iGerald." The assistant uses
`write_start`, `write_submit` for each task, and `write_again` for a change you ask for.
A connection made this way lives an hour at a time, renews itself for 90 days, and cannot approve, schedule or publish.

The rest of this page is for keys made by hand: Claude Code, other programs, and keys that may really publish.

## 1. Create a key

1. Sign in to iGerald and choose the workspace.
2. Open **Settings → Claude and other assistants**.
3. If asked, confirm your password (Account → Confirm password). Creating a key needs a recent password.
4. Give the key a name, tick what it may do, leave **Live** unticked for now, and choose **Create key**.
5. Copy the key. It is shown once; iGerald stores only a fingerprint of it.

Suggested first key: *Read the research*, *Start content*, *Read campaigns and previews*, *Read publication
status*. That lets Claude make content and show it to you, and nothing more.

## 2. Add it to Claude

The address is `https://<your iGerald address>/api/mcp`. The screen in step 1 shows it in full.

**Claude Code (terminal)**

```
claude mcp add --transport http igerald https://<your iGerald address>/api/mcp \
  --header "Authorization: Bearer <your key>"
```

**Claude (web, desktop, mobile): a custom connector**

1. Open the connectors page, choose **Add**, then **Custom → Web**.
2. Enter the address above and continue.
3. Under **Authentication** choose **No sign in**.
4. Under **Request headers** add `Authorization` with the value `Bearer <your key>`.

Claude connects from Anthropic's servers, so the address must be public and on the normal HTTPS port. This
follows Anthropic's own instructions, which may change:
<https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities> and
<https://code.claude.com/docs/en/mcp>. Read on 23 December 2026.

**Anything else that can send HTTP**: `POST /api/v1/tools/<tool>` with the arguments as JSON and the same
header answers with the same results.

## 3. What Claude can do

| Tool | Needs the permission | What it does |
|---|---|---|
| `research` | Read the research | Latest items the AI Brain collected. Titles and descriptions only. |
| `accounts` | Read campaigns and previews | Connected accounts; what can be published directly and what is prepared as files. |
| `create_content` | Start content | Starts research → plan → writing → checks → video → previews from one instruction. Publishes nothing. |
| `status` | Read campaigns and previews | Every piece: state, failed checks, educational review, whether it needs a person because of the law, preview link. |
| `approve` | Approve | Approves a finished piece that passed every check. Never a piece about the law, never a held one. |
| `schedule` | Schedule | Gives an **approved** piece a time on one account. Rehearsal unless the key is live. |
| `publish` | Publish | Sends an **approved** piece through the queue two minutes from now. Rehearsal unless the key is live. |
| `cancel` | Cancel | Stops a campaign that is still working, or withdraws a scheduled piece. |
| `analytics` | Read publication status | Per network: confirmed by the network or not, link, error. Metrics are `null` until collected. |

Every tool that changes something takes an `idempotency_key`. Claude repeats the same key when it retries, and
iGerald answers with the first result instead of doing the thing twice.

Example of what you can say to Claude once connected:

> Create a 45-second educational video showing how a small Italian business can use private AI to analyse its
> documents. English and Italian. Show me the previews when they are ready.

Claude calls `create_content`, follows it with `status`, and gives you the preview links. With a rehearsal key,
"publish it" answers with exactly what would be sent, to which account and when, and sends nothing.

## 4. Going live

Only after you have seen rehearsals you are happy with:

1. Follow `docs/LIVE-PUBLISHING.md` so that at least one account can really publish.
2. Create a **second** key with *Schedule* and/or *Publish* ticked and **Live** ticked. Keep the rehearsal key.
3. Give the live key to Claude only for the sessions where you want real sending.

A live key still cannot publish a piece nobody approved, a piece quality control held back, or a piece about
the law that a person has not approved. Autopilot's emergency stop also stops every key from creating, scheduling and publishing.

## 5. Stopping

**Settings → Claude and other assistants → Revoke.** The key stops working on the next call. Revoking needs
no password. To stop everything in a workspace at once, use **Autopilot → Stop**.

## Limits, plainly

- One key, one workspace. Organisations with several users and roles are not built.
- 60 calls a minute per key.
- Sign-in with OAuth is not built; the key is a fixed secret. Treat it like a password.
- The key's spending allowance is checked when content is started, against what the workspace has spent this
  month. It does not stop a run that is already working; the workspace's own limits do that.
