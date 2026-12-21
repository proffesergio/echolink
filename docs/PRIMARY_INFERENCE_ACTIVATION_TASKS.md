# Primary inference activation tasks

Desktop-side inference hosting is applied. These are the remaining steps to make
the worker use this desktop first and its own Ollama as fallback. Do not
republish, reset receipts or delete queued tasks during any step.

## Current state · 2026-12-08

| Item | State |
| --- | --- |
| Desktop (`DESKTOP-0C9K3S9`) Ollama listener | `0.0.0.0:11434`, verified on `127.0.0.1` and `192.168.102.174` |
| Desktop models | all routed bases and `echotent:*` aliases installed |
| Desktop GPU | real `echotent:qwen3-4b` LAN request: 6.0 s, `100% GPU`, 2.6 GB, 512 context |
| Desktop firewall | **pending** one elevated approval of `scripts/allow-inference-lan.ps1` |
| Worker PC | off at last check; worker/db/publisher still there |
| Worker code | needs this branch's code plus one graceful restart |
| Vercel dashboard | needs the frontend build that shows fallback fields |

## 1. Desktop firewall (this PC)

Run in an elevated PowerShell, approving the UAC prompt:

```powershell
cd C:\Users\void\Desktop\Music\echolink
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/allow-inference-lan.ps1 -RemoteAddress 192.168.102.148
```

Use the worker PC's actual address. If it changes, re-run the helper. The rule is
inbound TCP 11434 only, on the private LAN; nothing is opened to the internet.

## 2. Worker PC reachability

On the worker PC, with this desktop awake:

```powershell
Test-NetConnection 192.168.102.174 -Port 11434
Invoke-RestMethod http://192.168.102.174:11434/api/tags | Select-Object -ExpandProperty models
```

If TCP fails while the desktop listener is up, the Wi-Fi profile is Public and
the firewall rule is missing, or the router is isolating clients (guest SSID).
Fix the rule/network; do not move the worker.

## 3. Worker code and restart

The worker must run the same source as this branch. On the worker PC:

```powershell
git pull
npm run platform:restart
npm run platform:status
```

The graceful restart drains active preparation and preserves booked publishing
and unknown delivery receipts. The Vercel deployment alone does not update the
worker.

## 4. Owner console → Inference

Wait until no generation task is running, then enter:

| Field | Value |
| --- | --- |
| Ollama origin | `http://192.168.102.174:11434` |
| Machine profile | `Windows PC · 8 GB AMD GPU · 7 GB model cap` |
| Fallback origin | `http://127.0.0.1:11434` |
| Fallback profile | `Windows PC · quality · full CPU · 4.5 GB model cap` |
| Fallback model | `echotent:qwen3-4b` |

Click **Test & list installed models**, confirm both hosts are reachable and the
expected models are listed, then **Save inference host**. The save is refused
while a generation task is active; wait rather than forcing it.

Equivalent file on the **worker PC** (`platform/.local/inference-host.json`):

```json
{
  "url": "http://192.168.102.174:11434",
  "profile": "windows_amd8gb",
  "remote": true,
  "fallback": {
    "url": "http://127.0.0.1:11434",
    "profile": "windows_quality",
    "remote": false,
    "model": "echotent:qwen3-4b"
  }
}
```

A file edit is read at worker start; use `npm run platform:restart`.

## 5. Verify

1. The Owner console shows the primary and fallback reachable.
2. `ollama ps` on this desktop shows one model, loaded fully in VRAM.
3. One real bounded generation completes; operations telemetry records the host
   and model, with `fallbackHost` absent.
4. Stop this desktop's Ollama briefly, queue a preparation, and confirm it waits
   or moves to the fallback rather than producing a duplicate publish. Restart
   it and confirm the next request returns to the primary.
5. Booked publishing continues independently of inference availability.

Use a held preparation or the owner's existing QA path. Do not submit synthetic
news, website writes or social posts.

## Rollback

Set the worker host back to its own loopback and restart gracefully:

```json
{ "url": "http://127.0.0.1:11434", "profile": "windows_quality", "remote": false }
```

## Limits

- The desktop is a ready inference host, not a second worker. The worker,
  database (local PostgreSQL on 55432) and publisher remain on the old PC.
- If the old PC is off, nothing publishes even though this desktop is on.
- Two independent databases publishing to the same Pages would duplicate or
  diverge state. "Either PC runs everything" needs a shared writable database,
  shared prepared assets, worker/tunnel route failover and delivery
  reconciliation — a separate project from this inference failover.
