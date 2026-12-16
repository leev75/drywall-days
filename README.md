# Drywall Days

A cozy 3D game about the real steps of drywall work. You play Khelil, a drywaller building his own company,
one workday at a time. Built with Babylon.js, Havok physics and TypeScript, and runs in the browser.

**Status:** Phase 1 (the first wall). Playable now: walk a bare stud room in first person, push, pick up and
throw things on site, and screw off a hung sheet at the right depth.

## Controls (computer)

| Key | Action |
| --- | --- |
| W A S D | Walk |
| Mouse | Look |
| Shift | Sprint |
| Space | Jump |
| C or Ctrl | Crouch |
| E | Pick up / drop |
| Click (holding something) | Throw |
| Hold click | Drive a screw, release in the green band |
| G | Graphics high / low |
| Esc | Pause |

## Run it

```bash
npm install
npm run dev        # play locally with live reload
npm run check      # rule tests, type check + build, browser play test
```

## How the code is organised

```
src/
  core/      engine pieces: input layer, audio, physics, graphics settings
  systems/   game rules with no drawing: wall model, scoring, clock
  scenes/    the 3D places: job site and its loose props
  tasks/     one file per mini-game (screw now; measure, cut, hang next)
  player/    first-person movement, carrying things
  render/    procedural textures and materials, tool models, effects
  ui/        the HTML overlay (HUD, task card, tool belt)
  content/   jobs as JSON data
tests/
  unit/      rule tests (Vitest)
  e2e/       a robot that plays the built game in Chrome (Playwright)
```

The wall model is the heart of the game: every task reads it and writes to it, so early mistakes carry
forward to later steps.

## Workflow

Every feature follows the same loop: plan what "done" means, build it on a branch, the automatic checks run,
a preview is published, the owner plays it and comments, and once approved it is merged into `main`.
`main` always works. The design doc is the single source of truth for decisions.
