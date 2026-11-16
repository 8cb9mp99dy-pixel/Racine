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
- `tsc -b` emits the node project into `node_modules/.tmp/`. Never let a
  `vite.config.js` land next to `vite.config.ts`: Vite loads the `.js` first.
- No router, no Redux/Zustand — navigation is the tab state in `App.tsx` plus
  the overlay stack in `lib/nav.tsx`

## UI conventions

- **Two layouts, one tree.** Phone-first classes with `lg:` overrides — never
  a second component or a JS breakpoint check for layout. Below `lg` it is a
  single column with the bottom tab bar; at `lg` and up the sidebar
  (`components/SideNav.tsx`) takes over, the tab bar hides, `<Sheet>` becomes
  a centred panel over a dimmed page, and stacked `<Section>`s flow into
  columns via `.masonry` (they carry `break-inside: avoid`).
- The Globe screen is one screenful on desktop and must not scroll the page:
  a fixed-height flex column, the globe filling its pane (`fill` on
  `GlobeCanvas`, which measures the pane rather than the window), and the
  breakdown scrolling inside its own rail.
- Five tabs, Globe first — the globe is the home screen, drawn on the page
  background with no card around it.
- Minimalist: one neutral scale, one accent, three status hues, all as CSS
  variables in `index.css` surfaced as Tailwind tokens. Never hardcode a
  hex or a `gray-500`-style class in a component.
- **No emoji in the UI.** Iconography is `components/Icon.tsx` only.
- The brand mark is `<Logo>` (`components/Logo.tsx`), always centred and in
  `currentColor`. `LOGO_PATH` is the master drawing; `public/` holds the same
  tree on white for the PWA, favicon and notifications. Safari probes the root
  for `favicon.ico` and `apple-touch-icon.png`, so they stay there; bump the
  `?v=` in `index.html` whenever an icon changes, or Safari keeps the old one.
  A Safari "Add to Dock" app bakes its icon in at install time.
- English UI throughout, mobile-first, safe-area padding on fixed chrome.
- Full-screen flows are `<Sheet>` overlays pushed via `useNav()`, not routes.
- Booleans are never IndexedDB index keys; filter them client-side.
- Tone in user-facing copy: warm, never guilt-inducing ("3 links quietly
  drifting — no pressure"), never robotic.
- Someone marked `deceased` is never nudged about: no follow-ups, no
  overdue lists, no reminders surfacing in Today. Their status reads "In
  memory" and dates become remembrance. Everything stays editable.
- Swap the top overlay with `replace()` from `lib/nav.tsx` rather than
  `pop()` then `push()` — the latter can leave both sheets mounted.
- Delete a person with `deleteContact()`, never `softDelete('contact', …)`:
  it cascades to their interactions, reminders, opportunities, value log and
  connections, which otherwise surface as orphans.
- Any write that bypasses `writeRow()` (bulk imports, restores) must call
  `enqueueWrite()` itself, or it never reaches Supabase.
- Ask `shouldNudge()` (in `logic/status.ts`) before suggesting anyone in a
  list or a notification — never `daysOverdue() > 0` directly. It also
  excludes the deceased and never-contacted imports, which a LinkedIn
  export would otherwise pour into Today by the hundred.
- Dates the user sees or types are local: `todayYmd()`, `toLocalInputValue()`,
  `localMonthKey()` — never `toISOString().slice(…)`, which is UTC.
- A new field on a row type needs its column in `supabase/migrations/0001_init.sql`
  (plus an `add column if not exists` line) — `src/lib/schema.test.ts` fails
  until it is there.

## Testing

`npm test` runs Vitest against the pure logic. Keep new relationship rules
(status thresholds, warmth, promise detection, path finding) in
`src/lib/logic/` with a test rather than inline in a component. Build
contact fixtures with `makeContact()` from `src/lib/test-utils.ts` so a new
field does not break every test file.
