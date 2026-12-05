---
name: capsule-guide
description: View or change the AGY CLI Capsule statusline's layout mode, per-item visibility toggles, body text color, context/cache/quota alerts, and their yellow/red thresholds. Use for /capsule-guide or requests to adjust these CLI display preferences, not desktop Capsule settings.
---

<!-- agy-capsule-cli: managed skill -->

# agy-capsule-cli Guide & Settings

This skill configures the standalone agy-capsule-cli statusline, not the desktop app. Reply in the user's language. Do not change project files, documentation or AGY's main settings.

## Find the installed helper

Use the current environment's user home (Node `os.homedir()`). The helper is:

`<home>/.gemini/config/agy-capsule/cli/settings.mjs`

Resolve an absolute path and quote it for the current shell. Do not assume a username, repository location or working directory. On Windows, PowerShell's `$HOME` is suitable; on macOS/Linux/WSL use the native home. WSL and Windows are separate installations: do not silently edit the other environment's settings. If the helper is missing, say the standalone agy-capsule-cli needs to be installed or updated; do not install it automatically.

## View or change

With no requested change, run `node "<helper>" show` and present a short table of current values (layout mode, 12 flat visibility switches, body text color, alert styles, alert thresholds) and available choices. `defaultsUsed` lists missing/invalid entries that the renderer treats as defaults; mention that only when present. Viewing does not write anything.

If the user pastes a command from the web configurator (for example `/capsule-guide set mode compact show.cache on ...` or `/capsule-guide reset`), pass the subcommand and arguments directly to `node "<helper>" ...`.

### 1. Layout presets (`mode`)

| Preset | Description |
| --- | --- |
| `standard` (default) | Full 2-row view: Row 1 shortcuts + model, Row 2 all 12 display items on |
| `compact` | Minimal 2-row view: hides `Ctx`, `Cache`, cache %, and quota group name; keeps context %, capacity, 5h/weekly icons, quota %, and countdowns |
| `pi` | Single-row merged pi-agent style: `↑in ↓out RcacheRead CHhit% used%/cap` on the left, `◷ 5h (reset) ▦ weekly (reset) model · effort` on the right |

Switching presets resets `show.*` and custom `layout` overrides to that preset while preserving alert styles (`context`, `cache`, `quota`) and a custom `textColor`; a `textColor` still at the old mode's default moves to the new mode's default.

### 1b. Custom ordered block layout (`layout`)

You can customize block order and choose 1-row (merged) or 2-row layouts via `layout <left|right[;left|right]>` or `set layout <spec>` (use `layout default` to clear). Available blocks:
`shortcuts`, `model`, `effort`, `tokensIn`, `tokensOut`, `cacheRead`, `ttft`, `duration`, `tps`, `contextLabel`, `context`, `capacity`, `contextCompact`, `cacheLabel`, `cache`, `cacheCompact`, `quotaGroup`, `quota5hIcon`, `quota5h`, `reset5h`, `quotaWeeklyIcon`, `quotaWeekly`, `resetWeekly`.

### 2. Flat per-item visibility (`show.*`, 12 independent switches)

Every item is completely independent (no parent-gate dependencies):

| Side | Item | Key | `standard` | `compact` |
| --- | --- | --- | --- | --- |
| Left | `Ctx` label | `contextLabel` | on | off |
| Left | Context usage (`14.2%`) | `context` | on | on |
| Left | Window capacity (`(1.0M)`) | `capacity` | on | on |
| Left | `Cache` label | `cacheLabel` | on | off |
| Left | Cache hit (`98.4%`) | `cache` | on | off |
| Right | Quota group (`Gemini`/`Claude`/`Argon`) | `quotaGroup` | on | off |
| Right | 5h icon (`◷`) | `quota5hIcon` | on | on |
| Right | 5h quota (`96%`) | `quota5h` | on | on |
| Right | 5h reset countdown (`(2h 26m)`) | `reset5h` | on | on |
| Right | Weekly icon (`▦`) | `quotaWeeklyIcon` | on | on |
| Right | Weekly quota (`19%`) | `quotaWeekly` | on | on |
| Right | Weekly reset countdown (`(3d 23h)`) | `resetWeekly` | on | on |

Shorthands: `reset` toggles both `reset5h` and `resetWeekly`; `quota` toggles all 7 right-side quota items.

### 3. Body text color (`textColor`)

Applies to Row 2 body text (Row 1 shortcut/model bar stays calmly muted unless `plain`):

| Key | `inherit` (default) | `fixed` | `muted` | `faint` (pi default) | `plain` |
| --- | --- | --- | --- | --- | --- |
| `textColor` | Follows active terminal / color scheme foreground | Fixed black on light, white on dark | Soft muted gray (only yellow/red alerts stand out) | Lighter gray across the whole footer, like pi's own | No ANSI color codes at all |

### 3b. Quota marker (`quotaMark`)

The marker in front of the 5h and weekly quota: `symbol` (default) `◷` / `▦`; `emoji` `🕔` / `📅`; `zh` `伍` / `周`; `en` `5h` / `wk`. Example: `node "<helper>" set quotaMark en`.

`quotaMarkSpace` sets whether a space follows the marker, for every marker: `off` (default) `◷96%`; `on` `◷ 96%`. Example: `node "<helper>" set quotaMarkSpace on`.

### 3c. Countdown format (`countdownStyle`)

The quota reset countdown: `tight` (default) `97%(4h13m)`; `spaced` `97%(4h 13m)`; `zhTight` `97%(4时13分)`; `zhSpaced` `97%(4时 13分)`. Days show as `2天4时`. Example: `node "<helper>" set countdownStyle spaced`.

### 3d. TTFT prefix (`ttftLabel`)

`on` (default) shows `TTFT 1.2s` / `Total 10s` / `TTFT 1.2s-10s`; `off` drops the words: `1.2s` / `10s` / `1.2s-10s`. Example: `node "<helper>" set ttftLabel off`.

### 3e. Light/dark palette (`theme`)

`auto` (default) follows AGY's `colorScheme`, then the OS (Windows, macOS), then `COLORFGBG`, then dark. Use `light` or `dark` when colors look washed out or too faint on the user's terminal background, e.g. `node "<helper>" set theme dark`.

### 4. Alert modes

| Display | Key | Allowed values | Default |
| --- | --- | --- | --- |
| Ctx | `context` | `text` text alerts / 文字变色; `off` no alerts / 不提醒 | `text` |
| Cache | `cache` | `text`; `dot` dot alerts / 圆点变色; `off` | `dot` |
| Current model quota / 当前组额度 | `quota` | `text`; `dot`; `off` | `dot` |

`off` removes color alerts, not the metric itself; use `disable` or `show.<item> off` to hide an item.

### 5. Alert thresholds (`thresholds`)

| Key | Meaning | Unit / range | Default |
| --- | --- | --- | --- |
| `cacheAmber` | Cache turns yellow after this long since the last response | whole minutes, 1–999 | `3` |
| `cacheRed` | Cache turns red | whole minutes, 1–999 | `4` |
| `contextAmber` | Ctx turns yellow at this used % | whole percent, 1–100 | `75` |
| `contextRed` | Ctx turns red | whole percent, 1–100 | `90` |
| `quotaAmber` | Quota turns yellow at or below this remaining % | whole percent, 0–100 | `25` |
| `quotaRed` | Quota turns red at or below this remaining % | whole percent, 0–100 | `10` |

For cache and context, yellow must not be greater than red; for quota (remaining %), red must not be greater than yellow. Set both in one command when moving them together. Mode switches keep thresholds; `reset` restores the defaults. Only non-default values are written to `settings.json` under `thresholds`.

### Helper commands

```text
node "<helper>" show
node "<helper>" mode compact
node "<helper>" mode pi
node "<helper>" mode standard
node "<helper>" layout "tokensIn,tokensOut,cacheRead,cacheCompact,contextCompact|quota5hIcon,quota5h,reset5h,quotaWeeklyIcon,quotaWeekly,resetWeekly,model,effort"
node "<helper>" enable cache cacheLabel
node "<helper>" disable quota5hIcon quotaWeeklyIcon resetWeekly
node "<helper>" set textColor fixed
node "<helper>" set cache text quota off
node "<helper>" set mode compact show.cache on show.resetWeekly off
node "<helper>" set cacheAmber 30 cacheRed 60
node "<helper>" set contextAmber 60 contextRed 85
node "<helper>" set quotaAmber 40 quotaRed 15
node "<helper>" reset
```

Use `reset` only when the user asks to restore defaults. Translate natural language and shorthand to helper arguments. Ask which value only if the request is unclear. Ctx has no dot alert mode.

The helper validates values, preserves unrelated keys and returns the saved settings after readback. Report the actual result; if it fails, report the error without overwriting the file manually. Changes appear on the next AGY statusline refresh; an idle session may not refresh immediately.

## Explain alerts only when needed

- Ctx: yellow at `contextAmber`% used (default 75), red at `contextRed`% (default 90).
- Cache: yellow `cacheAmber` minutes after the latest completed model response (default 3), red after `cacheRed` minutes (default 4). This is an elapsed-time reminder, not proof of cache eviction. The dot is right of the cache section. When both `show.cache` and `show.cacheLabel` are off, local SQLite is not queried.
- Quota: yellow at rounded remaining percentage ≤`quotaAmber`% (default 25), red at ≤`quotaRed`% (default 10). The shared dot sits left of the quota block and reflects visible windows: a red weekly quota overrides; otherwise it follows 5h. A yellow week does not override 5h. Text mode colors each percentage separately.

Examples: `/capsule-guide`, `/capsule-guide 极简模式`, `/capsule-guide 缓存半小时变黄一小时变红`, `/capsule-guide 隐藏图标和周倒计时`, `/capsule-guide Cache 改成文字变色`, `/capsule-guide reset`.
