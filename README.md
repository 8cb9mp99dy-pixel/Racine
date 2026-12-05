<p align="center"><img src="assets/icons/logo.svg" width="120" alt="" /></p>

<h1 align="center">Racine</h1>

A personal relationship manager — a smart address book crossed with a small
personal CRM. Remember everyone you meet, never lose touch by accident, and
see your whole network on a globe.

## Importing contacts

Settings (the gear) → Import contacts takes a `.vcf` from an iPhone (Contacts →
Lists → touch and hold *All Contacts* → Export), a Mac (Contacts → File → Export
→ Export vCard) or iCloud, and LinkedIn's `Connections.csv`. Photos, every phone
and email, addresses, social profiles and year-less birthdays come across.
New people wait in the **Inbox** and only join the globe, Today and People once
kept; set-aside people are never deleted and can be brought back.

## How it is built

A plain static website: HTML, CSS and vanilla JavaScript modules. No
framework, no build step — the files in this repository are exactly what the
browser runs, served by GitHub Pages. Same architecture as Trackr.

| Piece | Where | What it does |
|---|---|---|
| Page | `index.html` | Loads the styles, the vendored map/graph libraries and `js/main.js`. |
| Data | `js/store.js` | One JSON document in `localStorage` (`racine-v1`), with `deepDefaults()` and ordered migrations. Saved on every change. |
| Photos | `js/photos.js` | Contact photos in IndexedDB, so they never fill the localStorage quota. |
| Screens | `js/screens/`, `js/sheets/` | Each screen is a function returning HTML; `js/ui/core.js` redraws and routes events. |
| Logic | `js/lib/` | Pure rules (status, warmth, promises, stats…), covered by `tests/`. |
| Libraries | `vendor/` | d3-geo, d3-force, topojson-client as plain files. |

Your data stays in your browser, and — once you connect sync in **Review →
Settings → Cloud sync** — in your own Supabase project (EU), so your Mac and
iPhone stay identical. The cloud only answers to your secret code; the SQL is
in `supabase/migrations/001_racine_sync.sql` and the engine in `js/sync.js`.
 **Review → Settings → Backup (JSON)**
downloads everything (photos included); **Restore backup** reads those files,
including backups from the previous React version of Racine.

## Run it locally

```bash
npm run serve        # http://127.0.0.1:8091/
npm test             # node --test on the logic
npm run check        # every file parses
npm run secrets      # before each commit: no keys, no data files staged
```

`npm` here only runs Node scripts; nothing needs to be installed.

## Never in this repository

API keys, Supabase keys, the sync secret, or any real contact data
(backups, exports, `.vcf`/`.csv` files). `.gitignore` and
`tools/dev/secret-check.sh` guard against it.
