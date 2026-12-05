import { blankContact, saveContact } from './api.js';
import { db } from './db.js';
import { putRows } from '../store.js';
/**
 * Import from LinkedIn's own export (Settings & Privacy → Data privacy →
 * Get a copy of your data → Connections). The file is a CSV with a few lines
 * of notes above the real header, so the header is found, not assumed.
 */
/** RFC 4180-ish: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quoted) {
            if (ch === '"') {
                if (text[i + 1] === '"') {
                    field += '"';
                    i++;
                }
                else
                    quoted = false;
            }
            else
                field += ch;
            continue;
        }
        if (ch === '"')
            quoted = true;
        else if (ch === ',') {
            row.push(field);
            field = '';
        }
        else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && text[i + 1] === '\n')
                i++;
            row.push(field);
            rows.push(row);
            row = [];
            field = '';
        }
        else
            field += ch;
    }
    if (field !== '' || row.length > 0) {
        row.push(field);
        rows.push(row);
    }
    return rows;
}
const MONTHS = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};
/** "12 Mar 2024" (LinkedIn's format) → "2024-03-12"; anything else → null. */
export function parseLinkedInDate(value) {
    const m = value.trim().match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})$/);
    if (!m)
        return null;
    const month = MONTHS[m[2].toLowerCase()];
    if (!month)
        return null;
    return `${m[3]}-${month}-${m[1].padStart(2, '0')}`;
}
export function parseLinkedInConnections(text) {
    const rows = parseCsv(text.replace(/^﻿/, ''));
    const headerIndex = rows.findIndex((r) => r.some((c) => c.trim() === 'First Name') && r.some((c) => c.trim() === 'Last Name'));
    if (headerIndex === -1)
        return [];
    const header = rows[headerIndex].map((h) => h.trim());
    const col = (name) => header.indexOf(name);
    const idx = {
        first: col('First Name'),
        last: col('Last Name'),
        url: col('URL'),
        email: col('Email Address'),
        company: col('Company'),
        position: col('Position'),
        connected: col('Connected On'),
    };
    const get = (r, i) => (i >= 0 ? (r[i] ?? '').trim() : '');
    const out = [];
    for (const r of rows.slice(headerIndex + 1)) {
        const first = get(r, idx.first);
        if (!first)
            continue;
        const url = get(r, idx.url);
        out.push({
            first_name: first,
            last_name: get(r, idx.last) || null,
            email: get(r, idx.email) || null,
            company: get(r, idx.company) || null,
            job: get(r, idx.position) || null,
            occupation: get(r, idx.position) || get(r, idx.company) ? 'employed' : null,
            links: url ? [{ label: 'linkedin', url }] : [],
            met_date: parseLinkedInDate(get(r, idx.connected)),
        });
    }
    return out;
}
/**
 * Adds people you do not already have. Someone whose name already exists is
 * left exactly as you wrote them — except that a missing LinkedIn link is
 * added, which is the one thing the export knows better than you.
 */
export async function importLinkedIn(text) {
    const parsed = parseLinkedInConnections(text);
    const existing = (await db.contact.toArray()).filter((c) => !c.deleted);
    const byName = new Map(existing.map((c) => [`${c.first_name} ${c.last_name ?? ''}`.trim().toLowerCase(), c]));
    let added = 0;
    let linked = 0;
    let skipped = 0;
    const fresh = [];
    for (const p of parsed) {
        const key = `${p.first_name} ${p.last_name ?? ''}`.trim().toLowerCase();
        const known = byName.get(key);
        if (known) {
            const url = p.links?.[0]?.url;
            const links = known.links ?? [];
            if (url && !links.some((l) => l.url === url)) {
                await saveContact({ ...known, links: [...links, { label: 'linkedin', url }] }, false);
                linked += 1;
            }
            else
                skipped += 1;
            continue;
        }
        // New people wait in the Inbox, like a phone import.
        const contact = blankContact({
            ...p,
            circle: 'work',
            met_context: 'LinkedIn',
            socials: p.links?.[0]?.url ? { linkedin: p.links[0].url } : {},
            links: [],
            triage: 'inbox',
            imported_from: 'linkedin',
        });
        fresh.push(contact);
        byName.set(key, contact);
        added += 1;
    }
    putRows('contact', fresh);
    return { added, linked, skipped };
}
