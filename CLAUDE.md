# Racine

Personal relationship manager — single user, offline-first, capture speed
matters. A plain static site (HTML + CSS + vanilla JavaScript, no framework,
no build step) on Trackr's architecture: served by GitHub Pages under
`/Racine/`, data in localStorage, optional Supabase sync. This file is about
how to work in this repo, not a changelog.

## Non-negotiable rules

1. No build step and no framework. What is in the repo is what the browser
   runs. `package.json` holds dev tools only; the app never needs
   `node_modules`.
2. Every path is relative (`js/main.js`, `assets/...`) — the site lives
   under `/Racine/`, never at `/`.
3. The public repo never holds real data or secrets: no backups, exports,
   API keys, Supabase keys or sync secret. Run `bash tools/dev/secret-check.sh`
   before every commit.
4. The data is one JSON document (`js/store.js`) in localStorage under
   `racine-v1`. Every write goes through `putRow()` (via `js/lib/api.js`),
   which saves and redraws. Never write to `data` without `save()`.
5. Soft delete only: a row is never removed, it gets `deleted: true`. Delete
   a person with `deleteContact()`: it cascades to their interactions,
   reminders, opportunities, value log and connections.
6. Shape changes: add the field to `defaultData()` / the row's `blank…()`,
   and when existing data must change, append a migration to `MIGRATIONS`
   and bump `SCHEMA_VERSION`. Never edit a migration that has shipped.
7. Photos live in IndexedDB (`js/photos.js`), not in the JSON: this origin
   (`8cb9mp99dy-pixel.github.io`) shares its localStorage quota with Trackr.
   Prefix every storage key with `racine-`.
8. No new dependency without asking first. Vendored libraries live in
   `vendor/` as plain files (d3-geo, d3-force, topojson-client → globals
   `d3` and `topojson`).

## Layout

- `index.html` — loads `styles.css`, `app.css`, the vendor scripts, then
  `js/main.js` as an ES module.
- `js/store.js` — the document, `deepDefaults()`, migrations, save,
  backup export/import (old React backups too).
- `js/selectors.js` — synchronous, cached reads (`contacts()`,
  `allInteractions()`, `lastInteractionMap()`…).
- `js/lib/` — pure logic and the write API, ported from the React version;
  `js/lib/db.js` is a small table-style façade so those modules read as
  before.
- `js/ui/core.js` — the rendering model (below). `js/ui/components.js` —
  shared pieces. `js/ui/nav.js` — current tab and the sheet stack.
- `js/shell.js` — sidebar, tab bar, current screen, sheets, palette.
- `js/screens/*.js` — the five tabs. `js/sheets/*.js` — full-screen sheets.
- `tests/` — `node --test`; `tests/expect.js` provides the matchers.
- `tools/dev/serve.js` — local static server (`npm run serve`, port 8091).

## Rendering model (js/ui/core.js)

- A screen or sheet is a function returning markup built with the `html`
  tagged template. It escapes every interpolated value; nest `html`
  results freely, and only wrap trusted, static strings in `raw()`.
  Never build markup by string concatenation — contact data is
  user-written.
- Events are delegated. In markup: `${onClick('people.open', contact.id)}`
  (also `onInput`, `onChange`, `onSubmit`, `onKeydown`). At module top
  level: `on('people.open', (event, el, id) => …)`. Handler names are
  global: prefix them with the module (`people.`, `form.`, `globe.`).
- `render()` redraws the whole app in the next frame. Data writes redraw
  on their own. Call `render()` after changing screen or sheet state.
- Focus, caret and scroll survive a redraw only for elements with an `id`
  or `data-key`, and scroll containers with `data-scroll-key`. Give every
  input a stable `data-key`.
- Text fields keep their text in state: an `onInput` handler stores
  `el.value` into the screen's or sheet's state (and calls `render()` only
  when something else on screen depends on it).
- Screen state is a module-level object in the screen's file. Sheet state
  lives in the overlay entry (`overlay.state`), so it disappears with the
  sheet.
- Animated widgets (globe, network graph) are islands: `defineIsland(type,
  {create, update, destroy})` and `island(type, key, props)`. The element
  survives redraws and `update` gets the new props.
- Components that report a value to their owner take
  `change: ['handler.name', ...args]` and call that handler with the new
  value as the last argument (`TagInput`, `VoiceNoteButton`, `CityPicker`).

## UI conventions

- Styling uses the same utility classes as the React version. `styles.css`
  holds exactly the utilities in use (extracted once from Tailwind, now a
  plain stylesheet: add a rule by hand when you use a new class). `app.css`
  holds the colour tokens and `.masonry`.
- **Two layouts, one tree.** Phone-first classes with `lg:` overrides —
  never a second component or a JS breakpoint check for layout. At `lg`
  and up the sidebar takes over, the tab bar hides, `Sheet` becomes a
  centred panel, and stacked `Section`s flow into columns via `.masonry`.
- The Globe screen is one screenful on desktop and must not scroll the page.
- Five tabs, Globe first. No emoji in the UI: icons come from `Icon()`
  only. The brand mark is `Logo()`, always centred, in `currentColor`.
- Minimalist: colours only through the tokens (`text-ink`, `bg-soft`,
  `text-muted`, `bg-ok`…). Never hardcode a hex in a component (the
  canvas widgets are the exception, as before).
- English UI throughout. Tone: warm, never guilt-inducing ("3 links
  quietly drifting — no pressure").
- Someone marked `deceased` is never nudged about. Their status reads "In
  memory" and dates become remembrance. Everything stays editable.
- Ask `shouldNudge()` (`js/lib/logic/status.js`) before suggesting anyone
  in a list or a notification — never `daysOverdue() > 0` directly.
- Dates the user sees or types are local: `todayYmd()`,
  `toLocalInputValue()`, `localMonthKey()` — never
  `toISOString().slice(…)`, which is UTC.

## Testing

`npm test` runs `node --test` on the pure logic; `npm run check` parses
every file. Keep relationship rules in `js/lib/logic/` with a test rather
than inline in a screen. Build contact fixtures with `makeContact()` from
`tests/test-utils.js`.
