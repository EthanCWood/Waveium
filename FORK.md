# Fork notes: telemetry-free, BYOK-only

This tree is a private fork of Wave Terminal. Two upstream features are switched off, controlled
by a single pair of flags:

| Flag | File | Effect |
| --- | --- | --- |
| `ForkDisableTelemetry` | [pkg/wavebase/forkflags.go](pkg/wavebase/forkflags.go) | no telemetry collected, stored or uploaded; no diagnostic ping; no "no-telemetry" status update |
| `ForkDisableWaveCloudAI` | [pkg/wavebase/forkflags.go](pkg/wavebase/forkflags.go) | the Wave cloud AI provider is rejected; only user-configured (`waveai.json`) modes are usable |

The renderer mirror of both flags lives in [frontend/util/forkflags.ts](frontend/util/forkflags.ts)
and only controls what the UI shows.

## What changed

### Telemetry removed (Go)

| Location | Change |
| --- | --- |
| [pkg/telemetry/telemetry.go](pkg/telemetry/telemetry.go) | `IsTelemetryEnabled()` always false; `RecordTEvent()` and `UpdateActivity()` return immediately; no activity/TEvent rows are written |
| [pkg/wcloud/wcloud.go](pkg/wcloud/wcloud.go) | `SendAllTelemetry`, `SendDiagnosticPing`, `SendNoTelemetryUpdate` are no-ops; `CacheAndRemoveEnvVars` skips the `WCLOUD_ENDPOINT` requirement (dev runs no longer need it) |
| [cmd/server/main-server.go](cmd/server/main-server.go) | the diagnostic ping and telemetry sender are not scheduled |
| [pkg/wshrpc/wshserver/wshserver.go](pkg/wshrpc/wshserver/wshserver.go) | `RecordTEventCommand`, `SendTelemetryCommand`, `WaveAIEnableTelemetryCommand` are no-ops |
| [pkg/wconfig/defaultconfig/settings.json](pkg/wconfig/defaultconfig/settings.json) | `telemetry:enabled` defaults to `false` |

Result: no requests to `api.waveterm.dev` / `ping.waveterm.dev`, and no `db_tevent` /
`db_activity` writes. The only remaining outbound traffic is the AI endpoint **you** configure.

### Wave cloud AI removed (Go + UI)

| Location | Change |
| --- | --- |
| [pkg/aiusechat/usechat-mode.go](pkg/aiusechat/usechat-mode.go) | `resolveAIMode` / `getAIModeConfig` reject any mode with `ai:provider: "wave"` or `waveai:cloud`; no premium→quick downgrade |
| [pkg/aiusechat/usechat.go](pkg/aiusechat/usechat.go) | `shouldUsePremium()` is always false; cloud modes fail with an actionable error |
| [pkg/wconfig/defaultconfig/waveai.json](pkg/wconfig/defaultconfig/waveai.json) | ships empty — no `waveai@quick` / `@balanced` / `@deep` cloud modes |
| [pkg/wconfig/defaultconfig/settings.json](pkg/wconfig/defaultconfig/settings.json) | `waveai:showcloudmodes: false`, no cloud `waveai:defaultmode` default |
| [frontend/app/aipanel/ai-utils.ts](frontend/app/aipanel/ai-utils.ts) | cloud modes are filtered out of the mode list |
| [frontend/app/aipanel/aipanel.tsx](frontend/app/aipanel/aipanel.tsx) | access gate requires a usable custom mode; cloud quota strip hidden |
| [frontend/app/aipanel/byoksetup.tsx](frontend/app/aipanel/byoksetup.tsx) | new empty state: shows the `waveai.json` template instead of the "enable telemetry" gate |
| [frontend/app/aipanel/waveai-model.tsx](frontend/app/aipanel/waveai-model.tsx) | default mode = your configured custom mode (or the first one), never a cloud mode |

## Configuring your own API

`~/.config/waveterm/waveai.json` (dev builds: `~/.config/waveterm-dev/waveai.json`):

```json
{
    "waveai@my-api": {
        "display:name": "My API",
        "ai:provider": "custom",
        "ai:apitype": "openai-chat",
        "ai:endpoint": "https://YOUR-API-HOST/v1/chat/completions",
        "ai:model": "YOUR-MODEL",
        "ai:apitokensecretname": "MY_API_KEY",
        "ai:capabilities": ["tools"]
    }
}
```

Then:

```bash
# store the key in the local secret store (never written to JSON)
wsh setsecret MY_API_KEY

# make it the default mode
wsh setconfig waveai:defaultmode=waveai@my-api
```

Or just pick it from the mode dropdown in the AI panel once it appears.

### Notes on the fields

- `ai:provider` can also be `openai`, `openrouter`, `groq`, `nanogpt`, `azure`, `azure-legacy`
  or `google` — those get endpoint/APIType/secret-name defaults, so usually only
  `ai:model` + the secret are needed.
- Local servers (Ollama / LM Studio / vLLM) work with `ai:provider: "custom"` and
  `ai:endpoint: "http://localhost:11434/v1/chat/completions"` — no key, and no traffic leaves
  the machine.
- `ai:capabilities` controls which tools are offered (`tools`, `images`, `pdfs`). Remove
  `tools` if your endpoint does not support tool calling.

## Terminal auto-logging (`term:autolog`)

A fork addition: every terminal block can append its live output to a log file.

```jsonc
{
    "term:autolog": true,
    "term:autologpath": "~/waveterm-term-logs/{date}-{conn}-{blockid}.log",
    "term:autolograw": false
}
```

- Path template supports `{blockid}`, `{conn}`, `{date}`, `{time}`, `{timestamp}`; the parent
  directory is created on first write, and `~` is expanded.
- Changes to the three settings apply immediately (no block reopen needed) — the terminal
  subscribes to the settings atoms.
- Only live pty output is logged: restored scrollback and the pty repaint after a page reload /
  re-attach are skipped (replay detection compares against the recently logged tail).
- Text mode (default) strips ANSI escapes, normalizes CR/CRLF, collapses long blank runs (the
  hallmark of cursor-positioned UIs) and replaces full-screen programs with
  `[tui session started: full-screen output omitted]` / `[tui session ended]` markers.
  `term:autolograw: true` writes the byte stream verbatim if exact replay is needed.
- Implementation: [frontend/app/view/term/termlogger.ts](frontend/app/view/term/termlogger.ts),
  [frontend/util/ansistrip.ts](frontend/util/ansistrip.ts), wired in
  [termwrap.ts](frontend/app/view/term/termwrap.ts) (live write path + settings subscription).

```bash
# dev builds have no wsh binary of their own; GetLocalWshBinaryPath now falls back to any
# wsh-*-<os>.<arch> shipped in dist/bin, so shell integration (and `wsh`) works in dev too
```

## Removed: legacy AI presets (`presets.json` / `presets/ai.json`)

The old "AI Widget preset" machinery is gone from this fork. It had been dead code upstream
since the new AI panel landed (v0.13): no runtime path applied a preset to an AI request, and the
only consumer left was a telemetry counter.

Removed:

| Location | What |
| --- | --- |
| `pkg/wconfig/settingsconfig.go` | `AiSettingsType`, `GetAiSettings()`, `MergeAiSettings()`, `FullConfigType.Presets`, `CountCustomAIPresets()` |
| `cmd/server/main-server.go`, `pkg/wavebase` | the preset telemetry counter and the `presets/` directory bootstrap |
| `pkg/telemetry/telemetrydata` | the `settings:customaipresets` property |
| `cmd/generateschema` + `schema/aipresets.json` | the presets JSON schema |
| `frontend/app/view/waveconfig/*` | the "AI Presets (deprecated)" sidebar entry and the deprecated section |
| `frontend/app/monaco/schemaendpoints.ts` | the `presets/ai.json` editor schema binding |
| `frontend/app/store/global-atoms.ts` | `hasCustomAIPresetsAtom` |
| `docs/docs/ai-presets.mdx` | the deprecated documentation page |

Configuring your own provider is unaffected: `waveai.json` (+ the secret store) is the only
thing the AI panel reads.

## New tab default (`app:defaultnewblock`)

Fork addition: a new tab can start as a **blank page** (no blocks at all).

```jsonc
{ "app:defaultnewblock": "blank" }   // "term" (default) | "launcher" | "blank"
```

- Backend: `GetNewTabLayout()` in [pkg/wcore/layout.go](pkg/wcore/layout.go) now reads the setting
  and returns an empty portable layout for `"blank"` (only a `clear` action is queued, so the tab
  really has zero blocks).
- UI: right-click the tab bar "+" button (horizontal and vertical tab bars) or right-click an
  empty area of the tab bar → **New Tab** submenu with Terminal / Launcher / Blank Page.
- `Cmd+N` and splits still create a terminal block unless `"launcher"` is selected.

## Dev convenience: fixed auth key

`emain/authkey.ts` now honours `WAVETERM_AUTH_KEY` when it is set (the Go side already did),
so dev scripts can start the app with a known key:

```powershell
$env:WAVETERM_AUTH_KEY = "<uuid>"; npm run dev
```

Note that `wsh` still requires a `WAVETERM_JWT` and therefore only works *inside* a Wave
terminal block, not from an external shell.

## Verifying the fork

```bash
go build ./...
go test ./pkg/aiusechat/...
npx tsc --noEmit && npx vitest run
```

Runtime checks:

- `wavesrv` logs must not contain `[wcloud] sending request` (telemetry upload).
- The AI panel shows "Wave AI: bring your own API" until a custom mode exists.
- Any mode with `ai:provider: "wave"` fails with
  `Wave cloud AI is disabled in this build; configure your own API in waveai.json`.

## Reverting

Set both constants in `pkg/wavebase/forkflags.go` and `frontend/util/forkflags.ts` to `false`
(the two sides must match), then rebuild. Nothing was deleted, so upstream behaviour comes back.
