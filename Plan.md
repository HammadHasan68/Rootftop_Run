# Plan — Pocket Panic: Rooftop Run

## 1. Product brief

### Goal

Create a fun, thrilling mobile arcade game people can pick up quickly and enjoy in short sessions. Players guide a courier through a lively rooftop route, collect parcels, avoid hazards, and reach extraction before time runs out.

### Audience and platform

- **Audience:** casual and arcade players who want a quick, replayable phone game.
- **Session length:** roughly 1–3 minutes.
- **Platforms:** Mobile Safari and Chrome from a shared TypeScript web project, with desktop browser support.
- **Orientation:** portrait; responsive to common phone aspect ratios and safe areas.
- **Connectivity:** core game works offline.
- **First prototype business model:** none. No ads, purchases, accounts, or network services.

### Experience goals

1. Understand the goal and basic control in the first run.
2. Feel in control even when the route gets tense.
3. Read each hazard early enough to make a choice.
4. Feel rewarded for collecting parcels and surviving a close call.
5. Reach a result and retry without friction.

## 2. Core game loop

1. Start from a simple title screen.
2. Swipe left/right to move between three lanes; swipe up to jump or down to slide.
3. Read the upcoming hazard and pick the right response: dodge rooftop gear, jump gaps, or slide under signs.
4. Collect parcels and optional bonus items.
5. Reach extraction before the countdown ends, or finish the run after being caught by a hazard.
6. Review score and parcel count, then retry or return to title.

## 3. Controls and game rules

- Horizontal swipe moves one lane per deliberate gesture; up jumps and down slides. Large on-screen jump/slide buttons are available throughout a run.
- Keyboard: left/right or A/D to change lanes, up/space/W to jump, down/shift/S to slide, Escape to pause.
- Three lanes are the primary decision space. Movement should be quick but never teleport in a way that obscures the route.
- Hazards use distinct silhouettes and labels: vents and water tanks are dodged, gaps are jumped, and low banners are slid under.
- Parcels increase score and show immediate pickup feedback.
- Hits use a short stun/recovery and grace window; repeated unavoidable damage is not allowed.
- The run ends at extraction or when the timer/health rule says it ends. Choose one clear failure rule for the first playable and keep it consistent in HUD and result copy.
- Pause is always available during a run. App focus loss pauses automatically and requires an explicit resume.

## 4. Scope

### Prototype (in progress)

- Vite + TypeScript project shell, responsive portrait layout, and layered original procedural rooftop visuals.
- Three-lane steering, shuffled cycles of four hazard types, parcel pickups, jump/slide moves, score/timer, pause, result, and retry.
- Desktop keyboard controls plus mobile swipes and large jump/slide buttons.
- Original synthesized arcade music with a visible mute toggle and saved preference.
- No external art or audio dependency, so the prototype can run without asset setup.

### First playable

- One courier with run, lane-change, jump, slide, hit, and finish feedback.
- One complete rooftop environment from reusable modular segments.
- Four clear hazards, parcel pickups, countdown, collision feedback, and extraction/failure result.
- Touch swipes and dedicated move buttons, pause, safe-area-aware HUD, settings, and local best score.
- Basic sound cues and vibration only when they add value; all optional.

### Later, only after first playable is fun

- A second rooftop theme/lighting treatment and additional controlled segment patterns.
- Earnable cosmetic courier variations with no gameplay advantage.
- Optional goals that work offline; avoid recurring network systems unless a clear player benefit is demonstrated.

## 5. Milestones and acceptance checks

### M0 — Project foundation

- Create Vite/TypeScript configuration, responsive page, source structure, and Vercel build settings.
- Confirm portrait orientation, logical viewport, stretch behavior, and touch input setup.
- Establish palette and placeholder drawing rules.

**Accept when:** dependencies install, `npm run build` succeeds, and Vercel can serve the static output.

### M1 — Movement feel

- Implement lane movement, gesture threshold, outer-lane clamping, and visible courier feedback.
- Add one hazard and a predictable collision/recovery path.
- Tune on a phone-sized viewport before adding content.

**Accept when:** steering feels responsive, movement is understandable, and a player can avoid or hit the hazard intentionally.

### M2 — Complete run loop

- Add timer, parcel count, score, extraction/failure result, pause, and retry.
- Add a short sequence of authored rooftop events with visible previews.
- Persist only a versioned local best score if stable across launch.

**Accept when:** launch → run → result → retry works without a dead end, including pause and interruption.

### M3 — Art, sound, and accessibility

- Create style sheet and replace prototype visuals with original/licensed courier, city, rooftop, hazard, and pickup assets.
- Add concise pickup, warning, impact, finish, and UI cues where useful.
- Add music/effect/vibration controls, reduced shake, and a second control scheme.

**Accept when:** a new player can distinguish gameplay objects at phone scale and play with audio disabled.

### M4 — Replay variety

- Add a second environment treatment and a small pool of fair segment patterns.
- Add a small cosmetic reward track earned through play.
- Tune pacing and difficulty from observed play sessions.

**Accept when:** consecutive runs have variety without unreadable or impossible combinations.

### M5 — Release readiness

- Validate current mobile Safari and Chrome, safe areas, and browser interruption behavior.
- Profile on a modest supported device; address frame pacing, heat, battery, and memory issues.
- Prepare icon, screenshots, store copy, privacy disclosures matching actual behavior, and signed builds.
- Audit asset licenses and test install, offline play, save behavior, interruption, and update.

**Accept when:** supported builds complete the full run loop reliably and all shipped content has documented rights.

## 6. Art direction

- Golden-hour city: warm sunlit edges, cool violet/blue shadows, bright courier accents.
- Bold, rounded shapes and expressive courier animation; avoid tiny details that disappear on phone screens.
- Keep rooftop playable surfaces, hazards, and pickups separated by silhouette and value.
- Distant buildings stay lower contrast than gameplay objects.
- Prefer reusable rooftop modules and a compact palette; add visual variety through signs, water tanks, vents, laundry, and skyline layers.
- Maintain a source asset and license manifest for every external or commissioned asset.

## 7. UX and accessibility checklist

- Keep HUD and controls clear of notches and system edge gestures.
- Use thumb-sized targets and concise labels.
- Give early hazard cues with shape, motion, and contrast; never color alone.
- Keep core play understandable with sound muted.
- Add reduced camera shake, avoid rapid full-screen flashing, and keep motion smooth.
- Pause after the app backgrounds; resume only after a clear player action.
- Test at narrow and tall portrait aspect ratios and with UI scaling where available.

## 8. Technical plan

- Start with a small scene tree: game/root, gameplay world, HUD, and result/pause overlays.
- Keep run state and tuning separate from drawing and input as the prototype grows.
- Use deterministic spawn patterns or record a random seed during development so a difficult run can be reproduced.
- Keep save data local, minimal, and versioned. No personal information.
- Avoid plugins and platform services until a specific feature requires them.
- Profile before adding pooling or other complexity. Protect input responsiveness first.

## 9. Risks and responses

| Risk | Response |
| --- | --- |
| Drag control feels imprecise | Tune gesture threshold and lane transition on device; offer buttons as an alternative. |
| Hazards feel unfair | Preview earlier, control event combinations, and add recovery grace. |
| Art makes lanes hard to read | Test at real phone scale; reduce background contrast and detail. |
| Run feels repetitive | Add authored pattern variety only after movement and core loop work. |
| Scope grows too early | Use milestone acceptance checks before adding content or online features. |
| Performance or battery is poor | Profile a modest target phone and reduce expensive effects/background layers first. |
| Asset rights are unclear | Track creator, source, license, attribution, and modifications before inclusion. |

## 10. Current status and next work

- [x] Define the concept and mobile design direction.
- [x] Establish contributor guidance and milestone plan.
- [x] Build the initial TypeScript web game and Vercel configuration.
- [x] Add jump/slide controls, four randomized hazards, and responsive result/QR layouts.
- [x] Add an original, muteable synthesized music loop.
- [x] Install dependencies and verify the production build (`npm run build` passes; output is generated in `dist/`).
- [ ] Check the revised UI on physical phones with short and tall screens.
- [ ] Tune hazard timing and touch sensitivity from phone play sessions.

The current build is an early playable slice. Physical-device layout and audio checks are still needed before calling it release-ready.
