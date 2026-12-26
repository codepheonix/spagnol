# Production on the HostBrr server

**Address:** https://social.igerald.it · **Server:** 5.175.233.238, 2 cores, 4 GB memory, 30 GB disk, Ubuntu 24.04
**Database:** the existing Supabase project (unchanged) · **Name:** one `A` record, `social`, at Register.it

## What runs
| Service | Does | Memory limit |
|---|---|---|
| `caddy` | HTTPS and its certificate; the only one with public ports (80, 443) | 160 MB |
| `web` | The site | 1.1 GB |
| `jobs` | Scheduler and job queue (the only scheduler) | 700 MB |
| `render` | Makes videos, one at a time | 2.3 GB |

`/opt/igerald-social`: `releases/` (this one and the one before), `current` (link), `shared/` (secrets, certificate, status),
`storage/media/`, `backups/`, `logs/`, `deployment/incoming/`.

## Everyday commands (as root, or with sudo)
```
igerald status                 services, disk, memory, release
igerald logs web 100           last lines of a service (web, jobs, render, caddy)
igerald restart                restart everything
igerald hold "reason"          nothing public goes out
igerald allow-publishing       let posts out again
igerald render-worker          give the video worker a new token
```

## Deploying
1. Push to `feature/ai-content-growth-engine`: checks run and a `candidate-<commit>` release is built. The server ignores it.
   To try one: `igerald deploy --tag candidate-<12 letters>`.
2. Move `main` forward (merge, never force-push). GitHub runs the same checks and publishes the release.
3. The server looks every five minutes, checks the checksums, backs up before a migration, starts the release and waits
   until it is healthy. If it is not, the previous release comes back by itself and that commit is skipped.

By hand: `igerald deploy`. Stop automatic updates: `igerald deploy --hold`; again: `igerald deploy --resume`.
A migration that drops or deletes is refused. After a person has read it: `ALLOW_DESTRUCTIVE=1 igerald deploy`.

## A new server from nothing
From the hosting company's console, as root:
```
curl -f https://raw.githubusercontent.com/codepheonix/spagnol/<commit>/deploy/start.sh -o s
bash s prepare <commit>        packages, firewall, Docker, folders, secrets; prints a VERIFIER line
bash s check                   after creating the database sign-in with that verifier
bash s install candidate-<12>  holds publishing, backs up, tests the backup, installs
igerald render-worker
bash s timers
```
The database sign-in: `create role sm_vps login noinherit password '<VERIFIER text>'; grant sm_app to sm_vps; alter role sm_vps set role = 'sm_app';`

## Way back to the console
HostBrr panel → server → console button, user `root`. This works when SSH does not. SSH password sign-in stays on, limited,
until a key for `igerald-admin` works; then set `PasswordAuthentication no` in `/etc/ssh/sshd_config.d/10-igerald.conf`.

## Checks and alerts
Every five minutes the server measures disk, memory, services, certificate and backup age. The app shows a notification when
something needs a person. If the whole server is down, nothing here can say so: that needs an outside check.
