# Cortex

A Claude Code mod that shows what Claude is doing, live: thinking, tool calls, files touched, subagents and usage. When Claude is quiet it plays animated sci-fi idle scenes.

Cortex only observes events. It makes no model calls, adds nothing to the prompt and makes no outbound network calls, so it costs zero tokens. Everything stays on your machine. `claude plugin validate .` lists every engine call the module makes, so you can check this yourself.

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

## Install

In a terminal session:

```
/plugin install cortex --marketplace Motorbike15/cortex
```

Answer `y` to add the marketplace, then pick a scope. From a shell: `claude plugin install cortex --marketplace Motorbike15/cortex`.
In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `Motorbike15/cortex`, then Add plugin.

Local, from a clone:

```
claude --plugin-dir <path-to-cortex>
```

## Requirements and limits

- Claude Code with mod support.
- Node.js on PATH, only for browser mode. Everything else works without it.
- The terminal animation and the orb respect reduced-motion settings and stop animating.
- Browser mode shows nothing live if the server is stopped; the page reports a lost connection.

## Troubleshooting

- **Browser mode does not start**: Node.js is missing. Install it and check `node --version` in the shell Claude Code uses.
- **Port busy**: Cortex tries 7777 to 7799. If all are taken, free one and run `/cortex browser` again.
- **Pane not showing**: run `/cortex`.

## License

MIT. See [LICENSE](LICENSE).
