# Notes for Claude working on this repo

- Owner is not a programmer. Explain in plain words. Before starting a feature or making a design decision,
  tell the owner the plan and show a preview, then wait for their go-ahead.
- Workflow per feature: plan "done" -> branch -> `npm run check` passes -> publish preview -> owner approves -> merge to main.
- Game rules live in `src/systems/` as plain TypeScript with Vitest tests. Scenes and tasks never hold rules.
- Units: rules use inches (real drywall sizes); the 3D scene uses metres (`IN = 0.0254`).
- Previews: `npm run build` produces `dist/` (index.html + assets/). Keep `base: './'` and a single JS bundle
  (`inlineDynamicImports`) so the build can be published as a private preview page.
- Previews load nothing from other websites: Babylon.js and the Havok wasm are bundled.
