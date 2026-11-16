<p align="center"><img src="public/icons/logo.svg" width="120" alt="" /></p>

<h1 align="center">Racine</h1>

A personal relationship manager — a smart address book crossed with a small
personal CRM. Remember everyone you meet, never lose touch by accident, and
see your whole network on a globe.

Offline-first PWA, English UI. One codebase, two layouts: a single column
with a bottom tab bar on a phone, and a sidebar with full-width, multi-column
screens on a Mac — where the Globe page fits one screenful and never scrolls.
Works entirely on your device; cloud sync is optional and added in one screen
when you want it.

## Running it

```bash
npm install
npm run dev
```

Open http://localhost:5173. On your phone, add it to the home screen and it
behaves like an app (offline included).

```bash
npm test      # unit tests
npm run build # production build into dist/
```

## The five tabs

| Tab | What it holds |
| --- | --- |
| **Globe** | The home screen: a slowly rotating globe (or flat map) drawn straight onto the page, showing everyone you know by city and hometown. Switch between individual **pins** and a **heatmap** of where your network is concentrated. |
| **Today** | Reminders due, meetings that just happened ("how did it go?"), birthdays, who to reach out to this week with a suggested opener, conversations awaiting a reply, upcoming meetups, and one rotating "have you seen X lately?" question. |
| **People** | The full list with status dots and warmth scores, semantic-ish search ("fintech Berlin"), circle/status filters, and the quick-capture flow. |
| **Network** | Pipeline (met → follow up → in discussion → opportunity → established), goals (what you want your network to help with, and who can), force-directed network graph with warm-intro paths, intro suggestions, network gaps, and event mode (target list before, triage after). |
| **Review** | Monthly stats without guilt, network-growth curve, new-people and interaction charts, a 52-week activity strip, relationship health and follow-up rings, circle and interaction splits, profile completeness with duplicate detection, message templates, and settings. |

## How the data works

- **Dexie/IndexedDB is the write target.** Every write is optimistic, then
  queued in an outbox and flushed. Nothing waits on the network.
- **Supabase is optional and configured at runtime** (Review → Settings).
  Everything created before you connect uploads as soon as you sign in.
- **Soft delete only** — rows are flagged `deleted`, never removed, so a
  delete on one device propagates instead of resurrecting.
- **Strict private mode** disables sync entirely; data never leaves the device.
- **Your data is portable**: a full **Excel workbook** (one sheet per
  category: people, work and education, places, how you met, personal
  details, interactions, reminders, gifts, value exchanged, opportunities,
  connections, reciprocity, plus a summary), a JSON backup that merges by
  `updated_at` on restore, and a contacts CSV. Phone contacts can be
  imported from a `.vcf` file without ever overwriting what you wrote.
- **Reminders**: opt-in system notifications when someone slips past their
  rhythm, with a grace period and a quiet window you set in Settings.
- **Privacy levels mean something**: a *sensitive* person's notes, family,
  gift and contact details stay hidden until you reveal them; *private* and
  *sensitive* people are never named in a notification (only counted), and
  the Excel export can leave them out entirely.
- **Imports**: phone contacts (`.vcf`) and LinkedIn (`Connections.csv`).
  Neither ever overwrites what you wrote; LinkedIn only adds the profile link
  to people you already have.
- **On a Mac**: ⌘K searches people and actions from anywhere; Escape closes
  the topmost panel.
- **Places the city list does not know**: when the search finds no match, drop
  the point on the globe or the flat map yourself. Racine keeps your name for
  it and borrows the country from the nearest known place, so the map and the
  country counts still work.

## Layout

```
src/
  lib/            data model (db.ts), api.ts, sync/, logic/, dates, geo, backup
  components/     shared UI (cards, chips, avatar, sheets, tag & city inputs)
  features/
    today/        Today screen
    contacts/     list, detail, form, quick capture, log, prepare-to-meet
    map/          globe canvas + map screen
    network/      pipeline, graph, intros, gaps, event mode
    review/       stats, templates, settings, sync badge
  data/           bundled world topology + world cities (offline geocoding)
supabase/         SQL migration + setup instructions
```

Design: one neutral scale, one accent, three status hues, defined as CSS
variables in `src/index.css` and exposed as Tailwind tokens (`bg-surface`,
`text-muted`, `border-line`…). Line icons only — no emoji anywhere in the UI.

The interesting logic is deliberately separate from React and unit-tested:
`logic/status.ts` (active / drifting / lost touch), `logic/warmth.ts`,
`logic/promises.ts` (turns "I need to send him…" in a note into a reminder),
`logic/suggestions.ts`, `logic/intros.ts`, `logic/graphpath.ts` (warm intros),
`logic/search.ts`, `logic/stats.ts`, `logic/quality.ts` (missing fields and
duplicates), plus `lib/xlsx.ts` (a dependency-free .xlsx writer) and
`lib/vcard.ts`.

**Capture order matters**: the first question is how you know them. Family
members never get asked where you met, and the free-text note comes last,
after everything structured is already down. Anyone can be marked as having
passed away — their profile stays complete and editable, and the app simply
stops nudging.

## When you want it on your phone

See [`supabase/README.md`](supabase/README.md) — one SQL file to paste, one
screen to fill in. Nothing else in the app requires setup.
