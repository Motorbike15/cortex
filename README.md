# Cortex

A Claude Code mod that shows what Claude is doing, live: thinking, tool calls, files touched, subagents and usage. When Claude is quiet it plays animated sci-fi idle scenes.

Cortex only observes events. It makes no model calls, adds nothing to the prompt and makes no outbound network calls, so it costs zero tokens. Everything stays on your machine. `claude plugin validate .` lists every engine call the module makes, so you can check this yourself.

## Setup

### 1. Check you have what it needs

- **Claude Code 2.1.345 or newer.** Check with `claude --version`, and run `claude update` if it is older. Claude Code means `claude` in a terminal, or the desktop app's **Code** view (the `</>` icon at the top left). Cortex does not run in the desktop app's Chat view, in claude.ai in a browser, or in cloud sessions.
- **Optional: Node.js,** only for browser mode. Check with `node --version`. Get it from https://nodejs.org.

### 2. Install

Run this in any terminal (PowerShell, Command Prompt, macOS Terminal):

```
claude plugin install cortex --marketplace Motorbike15/cortex
```

This installs it for your user account. That one install covers both the terminal and the desktop app's Code view.

Inside a terminal Claude Code session you can type `/plugin install cortex --marketplace Motorbike15/cortex` instead. Answer `y` to add the marketplace, then pick the `user` scope.

### 3. Open it

- **Terminal:** run `claude`, then type `/cortex`.
- **Desktop app:** click `</>` at the top left to switch to Code. Start a **new** session with **Local** shown at the bottom, then type `/cortex`.

If Claude Code asks whether you trust the folder, say yes. Mods stay off in folders you have not trusted.

### 4. Check it works

The pane opens with `◢ CORTEX` at the top. Ask Claude to do anything. While it works, a cyan line starting `◢ CORTEX ▸` appears above the prompt, and tool calls show up in the pane.

### Optional

- `/cortex browser` opens the full-screen dashboard in your web browser. This needs Node.js.
- `/cortex theme on` applies the matching dark theme. `/cortex theme off` restores yours.

## Where it shows up

- **Cortex pane**: opens at session start. On the desktop app it draws animated SVG scenes. In the terminal it draws a braille animation. Both show recent tool calls with status and duration, a tool histogram, running subagents, and context %, cost, rate limit and model.
- **Band above the prompt**: one line (current tool and target, call count, files edited). Shown only while Claude works.
- **Mini orb beside the prompt**: a small animated orb that follows Claude's state (idle, thinking, tool). Shows only where the prompt has room beside it (the terminal's fullscreen layout); the desktop app gives it none.
- **Browser mode**: full-screen canvas dashboard served locally. Needs Node.js on PATH.

## Idle scenes

After 10 s of quiet the pane switches to an idle scene and rotates every 25 s:

- **vortex**: orbital particle disc
- **constellation**: graph of the files touched
- **city**: point-cloud skyline, tallest towers are the most-used tools
- **signal**: signal-router wires into a starburst
- **helix**: double helix of recent tool calls, coloured by kind
- **radar**: sweeping radar with a blip per file touched
- **terrain**: wireframe landscape with peaks for the most-used tools

The terminal pane plays the first four as braille animation.

## Commands

| Command | Does |
|---|---|
| `/cortex` | Open the pane |
| `/cortex browser` | Start the local server and open the dashboard |
| `/cortex browser stop` | Stop the server |
| `/cortex theme on` | Apply the Cortex dark theme (opt-in, remembered across sessions) |
| `/cortex theme off` | Restore your own theme |

The pane also has a "Browser mode" button.

## Browser mode

Runs a small bundled Node.js server on 127.0.0.1, first free port from 7777 to 7799. It stops when the session ends or on `/cortex browser stop`.

Keys:

| Key | Does |
|---|---|
| `1` to `4` | Pin a scene (vortex, constellation, city, signal) |
| `L` | Pin the live view |
| `Space` | Unpin, return to automatic |
| `F` | Toggle fullscreen |
| `H` | Hide or show the HUD panels |

URL options: `?demo=1` runs a simulated session without Claude. `?scene=vortex|constellation|city|signal|live` starts pinned to a scene.

## Privacy and safety

- Server binds to 127.0.0.1 only.
- Requests must carry a `Host` of `127.0.0.1:<port>` or `localhost:<port>`, otherwise 403.
- GET and HEAD only; other methods get 405.
- No network calls out.
- Thinking and text are shown as character counts, never the content.

## Troubleshooting

| What you see | Fix |
|---|---|
| Claude replies "`/cortex` isn't installed in this session" as a chat message | You are in the Chat view. Switch to Code (`</>` at the top left) or use `claude` in a terminal. |
| A dialog asking for a Server URL starting `https://` | That is "Add custom connector", which is for MCP servers. Cortex is not one, so cancel it. You do not need to add anything in the app. |
| `/cortex` is missing in a Code session | Start a new session, because sessions that were already open do not pick up new plugins. Then run `claude plugin list` in a terminal and check that `cortex@cortex` is listed and enabled. If it is disabled, run `claude plugin enable cortex@cortex`. |
| Still missing | Check `claude --version` is 2.1.345 or newer, and that the folder is trusted. On a work or school account, an organization policy can block plugins. |
| `/cortex browser` says it needs Node.js | Install Node.js, then check that `node --version` works in a new terminal. |
| Browser mode port busy | Cortex tries ports 7777 to 7799. Free one, then run `/cortex browser` again. |
| No orb beside the prompt | It only fits in the terminal's fullscreen layout. The desktop app leaves no room for it. |
| The thinking counter says "hidden" | Some models stream their thinking without text, so there is nothing to count. |

## Update and uninstall

```
claude plugin update cortex@cortex
claude plugin uninstall cortex@cortex
```

## Limits

- The terminal animation and the orb respect reduced-motion settings and stop animating.
- Browser mode shows nothing live while its server is stopped, and the page reports a lost connection.

## License

MIT. See [LICENSE](LICENSE).
