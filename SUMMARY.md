# Alive Pass — Summary

Ran the approved "Alive pass" for Inhouse: all 8 workstreams, in order, each
verified (`tsc` for both tsconfigs + `vitest run`, all green) and committed
separately, then pushed straight to `origin/main` (no conflicts, no branch
fallback needed). 9 commits total (8 workstreams + a README update), 66
passing tests (up from 38 at the start — 28 new tests across walls, thoughts,
and mess).

## What shipped

**1. UI tokens.** `src/renderer/src/ui/theme.ts` + `ui.css` extract the
panel/button/input styles that had drifted across NavBar/Hud/SettingsView/
DevPanel; `.ih-btn`/`.ih-panel`/`.ih-card` classes carry hover transitions.

**2. Graphics fidelity.** Local IBL via drei `Environment` + three
`Lightformer`s (warm key, cool fill, horizon ring — no network presets),
`N8AO` in the postprocessing chain, 4x multisampling, `RoundedBox` swaps on
visible procedural boxes, higher cylinder segment counts, seeded procedural
textures (wood-plank / carpet / plaster) in `scene/textures.ts`, and a tone
mapping/shadow retune. Everything gated by `HAS_FULL_GPU`; the weak-GPU path
is untouched.

**3. Sims wall modes.** `wallMode: 'up' | 'cutaway' | 'down'` in
`worldStore` (default `'cutaway'`, i.e. today's look), a pure
`wallHeightFraction()` table function, and `scene/walls.tsx`
(`AnimatedWall` + `WallDecor`) that lerps wall height and keeps board/
whiteboard/window decor riding the animated top edge. A 3-way switch plus an
Overview button live in a new bottom-right Hud control cluster.

**4. Thought bubbles.** `behavior/thoughts.ts`: a pure, rand-injected
`pickThought()` with 4 pools (error/searching/longSession/idle), a
randomized 45–90s cooldown, and strict priority ordering. Wired into the FSM
at two points (idle-before-putter-roll, arrival-at-putter/lounge), rendered
in a distinct italic-serif bubble style.

**5. Ephemeral mess.** `behavior/mess.ts`: cans while hacking, crumpled
paper thrown at the bin while typing (~35% miss rate), 60–150s per-agent
cooldown, 4-item cap, clears on sleep. `scene/Mess.tsx` renders it plus a
new permanent trash-bin prop; a thrown paper triggers a brief `Punch` clip
via a new `Brain.gesture` field the FSM itself never touches.

**6. Birds + suburb.** `scene/Birds.tsx` — a ref-driven pool of birds
(3 on full GPU, 1 otherwise) flying quadratic-bezier arcs with flapping
wings, mounted in both Outdoors and StreetScene. Outdoors also gained a
conifer tree variant, 5 more hash-seeded trees/bushes, a picket fence
(~100 pickets in one `Instances` draw call), and a street lamp.

**7. Onboarding + demo.** An empty-street card ("Give your agents a home")
with Connect-agents / Play-a-demo-day buttons, a `demoPlaying` toggle in
`worldStore` shared with a new "Connect agents" panel at the top of
Settings.

**8. Create-a-Resident.** `ui/ResidentModal.tsx` — live rotating 3D robot
preview tinted by the chosen color, name, color swatches + hex input,
editable persona with a regenerate button, a home/room picker, and an
accessory picker. New `updateAgent`/`regeneratePersona` IPC channels, an
`AgentRegistry.update()`, and a DB migration adding `agents.accessory`.
Entry points: a "📦 new resident" chip in NavBar and "Customize" buttons on
Hud cards and Settings rows.

## Deviations from the brief

- **N8AO dependency.** The brief said `npm i -D n8ao`. I found
  `@react-three/postprocessing@3.0.4` already depends on and re-exports
  `N8AO` (bundling `n8ao@1.10.3`). I imported it from there instead of
  adding a second, differently-versioned copy as a direct dependency — same
  effect, no version conflict risk.
- **Trash bin sequencing.** Workstream 2's RoundedBox list mentions "new
  trash bin", but the bin itself is a Workstream 5 deliverable. I built it
  in Workstream 5 (open cylinder + RoundedBox rim, as explicitly permitted)
  rather than inventing it early.
- **Accessory stretch goal: attempted, not visually confirmed.** With no
  display available, I inspected the bundled robot GLB by hand-parsing its
  binary/JSON chunks (not the app's runtime) and found a clean, singular
  `Head` bone (node 12, under `Neck`, 74 nodes total, no naming collisions
  that would make attachment ambiguous). I implemented the antenna/cap
  attachment and the `agents.accessory` migration. I also added the
  requested dev-time `console.debug` bone-name log in `AgentCharacter.tsx`
  so this can be re-verified from a live run.

## Needs visual review (no display in this environment)

Everything above compiles and type-checks, but **none of it has been seen
rendered.** The highest-risk-of-looking-wrong items, roughly in order:

1. Wall mode transitions (`Up`/`Cutaway`/`Down`) — lerp rate, and whether
   wall-mounted decor (board/whiteboard/window) tracks the shrinking wall
   convincingly instead of clipping through it.
2. The Create-a-Resident modal layout (fixed 560px width, 170px preview
   panel) and whether the second `<Canvas>` for the live preview renders
   sanely alongside the main scene canvas.
3. Bird flight paths, the picket fence proportions/placement relative to the
   yard and existing trees, and the street lamp position at `[3, 0, 8.5]`.
4. Mess item placement (cans near the desk, paper arcing to/past the bin)
   and the trash bin's proportions.
5. Thought-bubble tail dots and general bubble styling/positioning.
6. Graphics changes broadly (IBL lightformer intensities/colors, N8AO
   strength, texture tiling) — tuned by eye-less judgment against the
   existing lighting setup, not previewed.
7. Accessory (antenna/cap) scale and position on the head bone.

Recommend running `npm run dev` and clicking through: street empty state →
demo day → a home view with wall modes cycled → opening the resident
customize modal → watching an agent hack/type long enough to see mess and a
thought bubble.
