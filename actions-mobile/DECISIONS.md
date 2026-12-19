# Decisions

## Design system and app migration — 2026-12-20

- The source of truth for the Expo app's visual language is `../design-system/Actions Design System.html`. Expo tokens and reusable text/input primitives live in `src/theme` and `src/ui`.
- Growth-area categories remain monochrome; ember is reserved for current/next emphasis rather than category color.
- Keep the Capacitor app until Expo workflow parity and legacy IndexedDB data migration have been reviewed and accepted. The current migration roadmap still lists incomplete workflows and no legacy import plan.
