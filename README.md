# Pocket Panic — Rooftop Run

A portrait, swipe-first mobile arcade game built with TypeScript, HTML Canvas, CSS, and Vite. It deploys as a static site to Vercel and runs in mobile Safari and Chrome.

## Visual direction

The game uses original, procedural 2.5D sunset artwork drawn in Canvas2D. Layered city silhouettes, rooftop details, animated laundry, clouds, birds, glowing parcel pickups, and a larger courier keep the scene lively while preserving the readable three-lane track. Courier poses animate for idle, running, jump, slide, near miss, and hit. There are no downloaded sprite assets or extra runtime dependencies. Canvas rendering and gameplay remain in `src/main.ts`; responsive HUD, touch controls, overlays, and the title courier are in `src/style.css` and `index.html`.

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Run the dev server, then scan the QR shown beside the game. It automatically uses your computer's local network address when the desktop page is open at `localhost`. Keep your phone and computer on the same Wi-Fi. If the scan still does not connect, use the `Network` URL printed by Vite in the terminal and allow Node.js through Windows Firewall on private networks. A public Vercel deployment gives you a QR code that works away from your local network.

## Deploy to Vercel

1. Push this folder to a Git repository.
2. Import the repository in Vercel.
3. Keep the detected Vite settings, or use build command `npm run build` and output directory `dist`.
4. Open the deployed URL. The desktop QR panel updates to encode that public URL; scan it with a phone camera.

The included `vercel.json` sets the Vite build and static output directory. No environment variables or backend are needed.

## Controls

- Tap **Tap to Run** to start.
- Swipe left or right to change lanes, up to jump gaps, and down to slide under banners.
- Tap the **Jump** and **Slide** buttons at the bottom for dedicated one-handed move controls.
- Tap the pause button in the top right; tap the overlay or **Back to It** to resume.
- On desktop, use Left/Right or A/D to change lanes, Up/Space/W to jump, Down/Shift/S to slide, and Escape to pause/resume.
- A playful original synth loop plays during a run. Tap the music-note button in the title or HUD to mute/unmute it; your choice is saved on the device.

The game stores only a local best score in browser storage. Audio cues are synthesized locally and are optional to the game loop. No account, analytics, ad, purchase, or network gameplay service is used.

## Project files

- `src/main.ts` — game loop, rendering, controls, storage, and QR generation.
- `src/style.css` — responsive mobile and desktop presentation.
- `index.html` — accessible app shell and overlays.
- `vercel.json` — static Vercel configuration.
- `AGENTS.md` and `Plan.md` — project standards and development milestones.
