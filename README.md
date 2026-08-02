# Inhouse

**Your agents, in-house.** A living 3D neighborhood for your AI agents, driven by
their real work.

The app opens on a cul-de-sac. Every home on the street houses up to three agents —
windows glow when someone inside is working. Build as many homes as you like and
choose each one's style: a cozy **house** (beds, corkboards, vintage CRTs) or an
**office** (nap couches, whiteboards, the water cooler).

Every project you run Claude Code in becomes a resident: a little robot with its own
room. When the real agent reads files, its robot walks to the bookshelf. When it
writes code, it sits at the desk — and the monitor on that desk shows its actual
work scrolling by. Errors bring a head-shake; waiting on your permission, it waves
at you; when the workday ends it lounges on the common-room sofa, and eventually
falls asleep in its bed.

No XP, no leaderboards. Personality lives in the artifacts:

- **Journal** — click the book on the nightstand to read first-person entries the
  agent writes about its actual work days, in its own persistent voice (generated
  via headless `claude -p`, using your existing Claude Code login).
- **Bulletin board** — pinned ideas, TODOs, and small victories accumulate.
- **Mailbox** — every few work days, someone in the house writes *you* a letter.
  The little red flag goes up.
- **Quiet room evolution** — books fill the shelf as files are read, desk clutter
  builds with hours worked, the plant grows with days active.
- **Keepsakes & gifts** — real milestones put objects on the picture rail (the
  framed first journal page, a medal for weathering fifty errors); gifts you give
  appear in the room, earn a dance, and get mentioned in the journal.
- **Settings** — build and rename homes, pick each home's design, move agents
  between homes, toggle narration, point at a different transcripts folder.
- **Wall modes** — a Sims-style Up / Cutaway / Down switch in the bottom-right
  control cluster; walls animate to their target height instead of snapping.
- **Thought bubbles** — between actions, agents occasionally think out loud
  (frustration, searching, a long session, or just idle musing), in a distinct
  italic-serif bubble style from the monospace action bubbles.
- **Desk mess** — soda cans pile up during hacking sessions, and crumpled
  drafts get thrown at (or past) the trash bin while typing; it all clears out
  once the agent goes to sleep.
- **Birds & a fuller yard** — a small flock drifts across the sky on lazy
  arcs, and the yard now has a picket fence, a street lamp, and a few more
  trees (including a conifer variant) scattered in.
- **Onboarding** — an empty street shows a "Give your agents a home" card with
  a one-click **Play a demo day** button, so there's always something alive to
  look at before you've connected a real agent.
- **Create-a-Resident** — customize any agent's name, color, persona (with a
  "regenerate" button), home, and an optional head accessory, via a live
  rotating 3D preview. A "📦 new resident" chip appears the moment a fresh
  agent connects.

## How it works

Zero configuration. Inhouse tails Claude Code's own session transcripts
(`~/.claude/projects/**/*.jsonl`, override with `INHOUSE_WATCH_DIR`) — nothing to
install into your workflow, nothing phones home, everything stays local (SQLite in
your user data folder).

## Develop

```bash
npm install
npm run dev        # dev app with HMR + DevPanel (fake event bursts, sim playback)
npm test           # vitest: parser, coalescer, FSM, routing, digester, tailer,
                    #   wall modes, thought bubbles, desk mess
npm run package    # Windows NSIS installer into dist/
```

## Architecture (short version)

- `src/main` — Electron main: transcript tailer (chokidar + byte offsets), JSONL →
  event parser, agent registry + traces (better-sqlite3), session digester, the
  narrator that turns finished sessions into journal entries, and the mailman.
- `src/renderer` — React Three Fiber scene: the house and yard, one room per agent,
  world-space characters with door-waypoint routing, live monitor screens, and a
  per-agent behavior FSM fed by a coalescer (events are summarized, never queued).
- `src/shared` — the normalized `AgentEvent` schema both sides speak.

Sim playback (`sim-scripts/demo-session.json`) drives the whole pipeline without a
live agent — press "▶ play demo" in the DevPanel.

## Art credits

Character: [Quaternius](https://quaternius.com) Animated Robot (CC0).
Furniture: [Kenney](https://kenney.nl) Furniture Kit (CC0).
Licenses are vendored alongside the models under `src/renderer/public/models/`.
