# Racine

Personal relationship manager — single user, offline-first, capture speed
matters. This file is about how to work in this repo, not a changelog.

## Non-negotiable rules

1. RLS enabled with an ownership policy (`auth.uid() = user_id`) on every
   table, for every operation.
2. Soft delete only — never `DELETE`. Every table has `deleted boolean`.
3. IndexedDB (Dexie) is the write target; Supabase is the source of truth
   when configured. Treat local storage as a cache iOS may wipe — pull
   before trusting local state on app open.
4. Every write goes through `writeRow()`: optimistic local write → outbox row
   (upserted by `(table_name, row_id)`, not appended) → flush.
5. Sync is optional and configured at runtime (Review → Settings), never at
   build time. The app must stay fully usable with no Supabase project.
6. Modular files: one component per file, one concern per module.
7. No new dependency without asking first — including routing and state
   libraries.

## Stack

- React + Vite + TypeScript, Tailwind (`darkMode: 'media'`, system only)
- Local data: Dexie/IndexedDB · Backend: Supabase (Postgres + Auth + RLS)
- PWA via `vite-plugin-pwa` (app-shell caching only — data lives in Dexie)
- Maps: `d3-geo` + `topojson-client` on canvas; graph via `d3-force`
- Tests: Vitest, on the pure logic in `src/lib/logic/` and `src/lib/dates.ts`
- No router, no Redux/Zustand — navigation is the tab state in `App.tsx` plus
  the overlay stack in `lib/nav.tsx`

## UI conventions

- Five tabs, Globe first — the globe is the home screen.
- English UI throughout, mobile-first, safe-area padding on fixed chrome.
- Full-screen flows are `<Sheet>` overlays pushed via `useNav()`, not routes.
- Booleans are never IndexedDB index keys; filter them client-side.
- Tone in user-facing copy: warm, never guilt-inducing ("3 links quietly
  drifting — no pressure"), never robotic.

## Testing

`npm test` runs Vitest against the pure logic. Keep new relationship rules
(status thresholds, warmth, promise detection, path finding) in
`src/lib/logic/` with a test rather than inline in a component.
