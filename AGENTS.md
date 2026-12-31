# AGENTS.md — Pocket Panic: Rooftop Run

Compact working notes for agents. Full product/milestone detail is in `Plan.md`; user-facing controls and deploy steps are in `README.md`. Every line here is repo-specific and easy to miss without help.

## Commands

- `npm install` — requires Node.js 20+
- `npm run dev` — starts Vite through `scripts/dev-server.mjs` on an ephemeral port. The script detects the machine's Wi-Fi IPv4, sets `VITE_DEV_NETWORK_URL`, and prints a Network URL so a phone on the same Wi-Fi can scan the QR code. If scanning fails, allow Node.js through Windows Firewall on private networks.
- `npm run build` — runs `tsc --noEmit` first, then `vite build`. Type errors fail the build. Output goes to `dist/`.
- `npm run preview` — serves `dist/` locally on `0.0.0.0`.

There is no test script and no test framework installed. Verify manually: launch → play → result → retry, including pause and tab-backgrounding.

## Architecture

- All game code is in one file: `src/main.ts` (~577 lines — game loop, Canvas2D rendering, input, localStorage, QR generation). `src/style.css` and `index.html` complete the shell. No scene tree exists yet; do not invent one. Keep gameplay rules separate from drawing/input only when the file becomes hard to change safely.
- Logical canvas is 390×844 (9:16 portrait), rendered at up to `devicePixelRatio` 2 via `fitCanvas()`.
- Three lanes at x = 112 / 195 / 278. Hazards: `gap` → jump, `banner` → slide, `vent` / `tank` → change lane. Hazard types are drawn from a shuffled 4-item bag.

## TypeScript constraints (verified in tsconfig.json)

`strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`, `verbatimModuleSyntax`, `allowImportingTsExtensions`, `moduleResolution: "Bundler"`, `noEmit`. `tsconfig.json` includes only `src/`. Do not leave unused locals or parameters — the build will fail.

## Runtime behaviors to preserve

- `localStorage` keys: `pocket-panic-best` and `pocket-panic-music`. All reads/writes are try/catch wrapped — private browsing can block storage, and the run must still work.
- Audio is synthesized via Web Audio API and is optional; every audio call is try/catch wrapped. Never make audio the only signal for a hazard or outcome.
- `visibilitychange` pauses the run when the tab hides; resume requires an explicit player action — never auto-resume.
- Keyboard: Left/Right or A/D lanes, Up/Space/W jump, Down/Shift/S slide, Escape pause.

## Deploy

Vercel static site. `vercel.json` uses build command `npm run build`, output directory `dist`, and a catch-all rewrite to `index.html`. No environment variables or backend. Push to Git, import in Vercel, keep detected Vite settings.

## Project rules

- Offline-first prototype: no accounts, analytics, ads, purchases, or network gameplay services. Do not add them.
- `qrcode` is the only runtime dependency. Add a plugin or dependency only when a concrete feature requires it.
- If a project-wide decision changes, update this file and `Plan.md` together so the project has one clear direction.
