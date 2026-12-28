# AGENTS.md — Pocket Panic: Rooftop Run

This file is the working agreement for programmers, artists, designers, and AI agents contributing to this project. Keep it practical and update it when a project-wide decision changes.

## Product at a glance

**Pocket Panic: Rooftop Run** is a portrait mobile arcade runner. A cheerful courier dashes across city rooftops, collects parcels, and dodges hazards on the way to an extraction point. Runs are short, controls are one-handed, and failure should feel fair enough that a retry is inviting.

The first goal is a satisfying offline core loop. Do not add accounts, network requirements, analytics, ads, or purchases to the prototype.

## Current project decisions

- Engine: TypeScript, HTML Canvas, CSS, and Vite. Keep the game dependency-light.
- Hosting: Vercel static deployment. The same build must run locally and in a mobile browser.
- Targets: current mobile Safari and Chrome; desktop browsers support development and playtesting.
- Orientation: portrait. Design against a 9:16 logical canvas and adapt to taller or wider phones.
- Initial input: one-finger horizontal/vertical swipes, on-screen jump and slide buttons, and keyboard controls for desktop.
- Visual direction: layered golden-hour rooftop city, parallax skyline, chunky silhouettes, warm rim light, expressive courier animation, and high-contrast hazard shapes.
- First release direction: offline play, local progress, no ads or purchases.

If a later change conflicts with one of these, update this section and `Plan.md` together so the project has one clear direction.

## Player experience rules

- The player should understand the goal and controls within the first run.
- Keep the courier, lanes, pickups, and hazards readable at actual phone size. Silhouette and value contrast come before decorative detail.
- Telegraph hazards before they become dangerous. Do not make a safe route depend on a last-frame reaction.
- Use forgiving lane transitions and a brief hit grace period. Avoid chaining unavoidable hits.
- Keep the HUD compact: time, parcel count, and pause. Use short, direct copy.
- Pause when the app loses focus. Never resume a run unexpectedly after interruption.
- A complete run, result, and retry should be quick and clear.

## Gameplay and input

- The route has three lanes. Horizontal gestures move one lane at a time; clamp movement at the outer lanes.
- Vertical swipe up jumps gaps; vertical swipe down slides beneath low signs. Jump and slide also have separate large on-screen buttons.
- Vents and tanks require a lane change. Gaps require a jump; low banners require a slide. Preview each hazard early and label its action cue.
- Inputs should work with one pointer. Avoid requiring simultaneous taps and drags.
- Keyboard controls: left/right or A/D to switch lanes, up/space/W to jump, down/shift/S to slide, and Escape to pause.
- Make movement, collision, scoring, and run-state decisions deterministic where practical. Keep gameplay tuning in named constants or a shared configuration resource.
- Clearly distinguish hazard outcomes from missed pickups. Use more than color to identify game objects.
- Support pause, resume, restart, and app interruption in every active gameplay state.

## Engineering standards

- Follow the repository's existing structure and naming style. Keep gameplay rules separate from presentation as the project grows.
- Prefer small scripts and scenes with explicit responsibilities over a monolithic controller. A tiny prototype may start in one scene, but split it before it becomes difficult to change safely.
- Avoid unexplained magic values, per-frame allocations, and unbounded object creation. Optimize after profiling, not by guesswork.
- Validate save data and handle missing or corrupt local data without crashing. Version save formats before adding persistent progression.
- Do not commit secrets, personal data, editor caches, build outputs, or assets without documented rights.
- Add comments to explain non-obvious decisions, not to narrate straightforward code.
- Do not add plugins or dependencies unless they solve a concrete need and their maintenance and license are understood.

## Art and audio standards

- Create a small style guide before a large art pass: palette, lighting, shape language, scale, and animation timing.
- Use modular rooftop pieces that keep the playable route visually distinct from the distant city.
- Keep effects readable and lightweight. Reduce background detail before reducing gameplay clarity.
- Use original or properly licensed art, fonts, and audio. Track creator/source, license, attribution requirements, and any modifications in an asset manifest.
- Audio must be optional and must not be the only way to detect a hazard or understand an outcome. The background loop must have a visible mute toggle and stop while paused.

## Accessibility and comfort

- Make the game playable with audio off and with a single pointer.
- Do not use color as the only signal. Keep text readable and UI inside display safe areas.
- Offer reduced camera shake and avoid rapid full-screen flashes.
- Keep touch targets comfortable for thumbs. Consider scalable UI and a non-drag control option before release.
- Provide independent music, effects, and vibration settings once those features exist.

## Working workflow

1. Read this file and the relevant plan section before changing project-wide behavior.
2. Inspect nearby scenes and scripts; extend established patterns instead of introducing a second architecture.
3. Make one cohesive change at a time and keep scenes, scripts, and documentation in sync.
4. For gameplay changes, verify the intended input, visual feedback, pause behavior, and retry path in the relevant build.
5. State exactly what was checked. Do not claim a device/emulator check if only the editor or static inspection was available.
6. Keep generated/imported files out of source control unless the project explicitly needs them.

## Verification expectations

- Verify narrow and tall portrait layouts, safe areas, touch input, pause/resume, and app backgrounding on mobile browsers before release.
- Run a full launch → play → result → retry path, including failure and interruption paths.
- Profile representative gameplay on a modest supported phone. Aim for stable 60 FPS where practical, while preserving input responsiveness.
- Check the Vite production build and deployed Vercel URL; a successful desktop run does not validate mobile layout or touch behavior.
- Only run checks relevant to the requested work. Report unavailable tools and unverified behavior plainly.

## Definition of done

A change is complete when it meets its stated acceptance criteria, works with the intended mobile interaction, keeps visual feedback clear, follows these project rules, and has been checked in the available target context. List any limitation that could affect the next contributor or player.
