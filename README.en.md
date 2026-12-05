# agy-capsule-cli

[中文](./README.md) | **English**

A statusline for Antigravity CLI (`agy`) that is **fully customizable**: choose what to show, what to hide, and how it's colored.

![Light and dark preview](docs/preview.png)

## 👉 [Open the Web Configurator, tweak it, and send the result to your agent](https://lumidarin.github.io/agy-capsule-cli/)

## Install

Requires Node.js 22.13+ and AGY CLI. Send this in `agy` to let the agent install it:

```text
Please follow https://github.com/Lumidarin/agy-capsule-cli/blob/main/docs/install.md#english to install agy-capsule-cli for me.
```

Or manually:

```sh
git clone https://github.com/Lumidarin/agy-capsule-cli.git ~/agy-capsule-cli
cd ~/agy-capsule-cli
node cli/install.mjs
```

Restart `agy` afterwards. To update, pull and re-run `node cli/install.mjs` (settings are kept); to uninstall, run `node cli/install.mjs uninstall`.

## Customize

You can change: which blocks show, their order and 1/2-row layout, each block's style, context/cache/quota alert style and yellow/red thresholds, the quota marker (◷▦ / 🕔📅 / 伍周 / 5h wk, with or without a space after it), the countdown format (4h13m / 4h 13m / 4时13分 / 4时 13分), and body text color.

- **Web Configurator**: the easiest way, see above.
- **Natural language**: `/capsule-guide compact mode`, `/capsule-guide hide icons and weekly reset`.
- **CLI**: `node ~/.gemini/config/agy-capsule/cli/settings.mjs show | mode | layout | set | reset`, e.g. `set cacheAmber 30 cacheRed 60`.
- **Edit** `~/.gemini/config/agy-capsule/cli/settings.json` directly.

## Notes

Data comes only from the stdin payload AGY provides (Cache alerts also read a timestamp from the local session SQLite, read-only). No network, no message text. Verified on Windows + AGY CLI 1.5.10; other platforms are untested.

[Installation Guide](docs/install.md#english) · [MIT License](LICENSE)
