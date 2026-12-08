# Primary inference host with fallback

This runbook moves content inference from the live worker PC to the Ryzen
3600X / 16 GB / RX 5500 XT desktop while keeping the worker PC's own Ollama as
a fallback. It does not move the worker, database, bridge or publisher.

## Topology

| Role | Machine | Address | Profile |
| --- | --- | --- | --- |
| Worker, database, bridge, publisher | old PC (`COMMUNICATION_2`) | `192.168.102.148` | — |
| Primary inference | Ryzen desktop | `192.168.102.174:11434` | `windows_amd8gb` |
| Fallback inference | old PC, loopback | `127.0.0.1:11434` | `windows_quality` |

The worker sends each local generation to the primary host. Only a refused or
reset connection moves the request to the fallback. A reachable host that
rejects a model or exceeds its generation time budget stays on that host and
remains queued; its output is never silently regenerated elsewhere. The
emergency memory guard and per-host model-size caps still apply on both hosts.

## 1. Prepare the Ryzen host

Applied on 2026-12-08 (this desktop, `DESKTOP-0C9K3S9`): `OLLAMA_HOST` is now
`0.0.0.0:11434`, Ollama was restarted, and `/api/tags` answers on both
`127.0.0.1` and `192.168.102.174`. A real bounded `echotent:qwen3-4b` request
over the LAN origin returned in 6 s with 100% GPU offload. The current DHCP
lease is **192.168.102.174** (the earlier runbook used .191); reserve it in the
router. The remaining desktop-side step is the inbound firewall rule below,
which needs one elevated PowerShell approval.

Ollama must accept private-LAN connections. Keep it off the public internet.

```powershell
# User environment, then restart Ollama so the listener changes.
setx OLLAMA_HOST "0.0.0.0:11434"
setx OLLAMA_NUM_PARALLEL "1"
setx OLLAMA_MAX_LOADED_MODELS "1"
setx OLLAMA_MAX_QUEUE "4"
setx OLLAMA_CONTEXT_LENGTH "4096"
setx OLLAMA_KEEP_ALIVE "30s"
setx OLLAMA_NO_CLOUD "1"

Get-Process 'ollama app','ollama' -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Process "$env:LOCALAPPDATA\Programs\Ollama\ollama app.exe"
```

Bind all interfaces so loopback health checks and the LAN worker both work.
Restrict inbound traffic to the worker PC. Run this in an **elevated**
PowerShell once (the helper is idempotent and defaults to the private subnet):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/allow-inference-lan.ps1 -RemoteAddress 192.168.102.148
```

Equivalent manual rule:

```powershell
New-NetFirewallRule -DisplayName "EchoLink inference host (private LAN)" `
  -Direction Inbound -Action Allow -Protocol TCP -LocalPort 11434 `
  -RemoteAddress 192.168.102.148 -Profile Any
```

The Wi-Fi network is currently classified **Public**; the rule above is scoped
to one source address instead of opening the port to the subnet. Reserve
`192.168.102.174` (desktop, current lease) and the worker PC's address in the
router so a DHCP lease change cannot break the route. Never publish `11434`
through the tunnel or a port forward.

The desktop listener is now applied and verified over the LAN. `Guest_BIDS` is a
guest Wi-Fi profile; if the router enables client isolation, the worker cannot
reach this PC even with the firewall rule. Confirm the TCP path from the worker
before the cutover:

```powershell
# Run on the worker PC.
Test-NetConnection 192.168.102.174 -Port 11434
```

If that fails while the firewall rule is present, use a non-isolated LAN, a
direct Ethernet link, or a private hotspot instead of the guest SSID.

Verify the listener and models on the desktop:

```powershell
Get-NetTCPConnection -LocalPort 11434 | Select-Object LocalAddress,LocalPort,State
ollama list
ollama ps
```

From the worker PC, verify reachability before changing the worker:

```powershell
Invoke-RestMethod http://192.168.102.174:11434/api/tags | Select-Object -ExpandProperty models
```

## 2. Install the production models on the Ryzen host

Install every base model that the live Page connections name, or those tasks
fail on the primary even though the host is reachable. The current routes use
`gemma3:4b-it-q4_K_M` for writing/design, `echotent:qwen3-4b` for news review
and structured tasks, and `echotent:gemma2-2b`/`echotent:phi3-3.8b` on the
efficient-route variant. Pull all four bases first; `npm run ai:setup` creates
the `echotent:*` aliases from the installed bases and skips anything still
missing.

```powershell
ollama pull gemma3:4b-it-q4_K_M
ollama pull gemma2:2b
ollama pull phi3:3.8b
ollama pull qwen3:4b-instruct-2507-q4_K_M
npm run ai:setup
```

The stronger primary model is a Qwen3 8B alias; its Q4_K_M weights are about
5.2 GB and fit the 8 GB card with a measured context. Keep the 4B alias on both
machines.

```powershell
ollama pull qwen3:8b
ollama create echotent:qwen3-8b -f .\models\echotent-qwen3-8b.Modelfile
```

The Modelfile keeps the Echotent factual/editorial system prompt and leaves GPU
layers and thread count to the operator profile. Re-route writing tasks to
`echotent:qwen3-8b` only after the measured check below shows it stays in VRAM.

Before assigning tasks, run a real bounded check and record:

- `ollama ps` `size_vram` versus total size (full GPU offload is expected);
- tokens/second and load time for a Bengali news paragraph;
- whether the 8 GB card spills to CPU at 8,192 context.

Measured on 2026-12-02 (Ollama 0.40.19, Vulkan, RX 5500 XT 8 GB):

| Model | Context | Loaded size | VRAM | Full GPU | Output speed |
| --- | --- | --- | --- | --- | --- |
| `qwen3:8b` | 4,096 | 5.50 GB | 5.50 GB | yes | 31.3 tok/s |
| `qwen3:8b` | 8,192 | 6.11 GB | 6.11 GB | yes | 31.3 tok/s |
| `echotent:qwen3-8b` | 8,192 | 6.11 GB | 6.11 GB | yes | 31.0 tok/s |

The 8,192-context load leaves about 1.8 GB of the 8 GB card for the
desktop/compute, so 8,192 is the safe ceiling for long-form tasks. Do not raise
it without re-measuring. `echotent:qwen3-8b` is created from
`models/echotent-qwen3-8b.Modelfile` and reports `completion,tools,thinking`
with thinking levels `false,true`, so the platform's `think:false` requests are
accepted.

If the model spills, lower the connection's `contextTokens` to 4,096 or use the
4B alias for that task. Do not raise the profile's model cap to force a larger
checkpoint.

## 3. Switch the live worker

Preferred path: **Owner console → Inference**. It drains active generation
before saving, so do not bypass it during a publish.

| Field | Value |
| --- | --- |
| Ollama origin | `http://192.168.102.174:11434` |
| Machine profile | `Windows PC · 8 GB AMD GPU · 7 GB model cap` |
| Fallback origin | `http://127.0.0.1:11434` |
| Fallback profile | `Windows PC · quality · full CPU · 4.5 GB model cap` |
| Fallback model | `echotent:qwen3-4b` |

Click **Test & list installed models**, confirm both hosts and the expected
models, then **Save inference host**. The save is refused while a generation
task is running; wait for it rather than forcing a restart.

Equivalent file (`platform/.local/inference-host.json` on the worker PC) if the
console is unavailable:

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

A file edit is read at worker start. Use `npm run platform:restart` (graceful
drain) rather than killing the worker. The worker code change also needs one
graceful restart after `git pull`; the Vercel push alone does not update it.

## 4. Route tasks to the right model

Keep `automaticRouting` on and set the connection's models in the Page's text
connection. A safe starting map:

| Purpose | Model |
| --- | --- |
| `news_article`, `journal_article` | `echotent:qwen3-8b` |
| `news_review`, `journal_review` | `echotent:qwen3-8b` |
| `storyboard`, `reference_analysis` | `echotent:qwen3-8b` |
| `design_brief`, `product_caption` | `echotent:qwen3-8b` |
| `product_analysis` | `echotent:qwen3-8b` |
| `research` | `echotent:qwen3-4b` |
| `news_caption`, `first_comment`, `instagram_caption` | `echotent:qwen3-4b` |
| `automaticFallback` | on |
| `fallbackModel` | `echotent:qwen3-4b` |

Set `contextTokens` to 8,192 for the long-form tasks and 2,048–4,096 for short
captions. The profile caps output; do not raise `maxOutputTokens` beyond it.
Each Page keeps its own `nichePreset` and `domain_preset`; both are injected
into the system prompt independently of the model route.

Every model named in `model`/`taskModels` must be installed on the primary host,
because a reachable host with a missing model is a hard error, not a failover.
The fallback host only needs the single `Fallback model` above; the worker
substitutes it for whichever primary model was routed.

## 5. Verify before leaving it live

1. Owner console shows the primary and fallback as reachable.
2. `ollama ps` on the desktop shows the selected model with `size_vram` equal
   to its full size (no CPU spill), and only one model loaded.
3. One real bounded generation completes; the operations snapshot records
   `fallbackHost` absent and the expected model name.
4. Stop the desktop Ollama briefly (`Stop-Process`), queue a preparation, and
   confirm it waits or moves to the fallback rather than producing a duplicate
   publish. Restart the desktop and confirm the next request returns to the
   primary.
5. Confirm booked publishing is unaffected: the worker's scheduler is
   independent of inference availability.

Do not submit synthetic news, website writes or social posts for this check.
Use a held preparation or the owner's existing QA path.

## 6. Rollback

Set the host back to the old PC's loopback and restart gracefully:

```json
{ "url": "http://127.0.0.1:11434", "profile": "windows_quality", "remote": false }
```

Then `npm run platform:restart` on the worker PC. The code is backward
compatible: without a `fallback` key, requests use the single saved host. If
only the desktop is at fault, leave the worker file alone and start Ollama on
the desktop; the next request retries the primary. Do not delete queued tasks
or republish a held item to recover from an inference outage.
