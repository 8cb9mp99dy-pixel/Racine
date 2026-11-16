import { blankContact, saveContact } from './api.js';
import { db } from './db.js';
/**
 * Import from a phone's exported .vcf file. Deliberately conservative: it
 * only fills name, nickname, birthday, job, company, city and links, and
 * skips anyone whose name already exists, so re-importing never duplicates
 * or overwrites what you have written yourself.
 */
function unescape(value) {
    return value.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');
}
/** Unfolds RFC-6350 line continuations (a leading space or tab). */
function unfold(text) {
    const out = [];
    for (const raw of text.split(/\r\n|\r|\n/)) {
        if (/^[ \t]/.test(raw) && out.length > 0)
            out[out.length - 1] += raw.slice(1);
        else
            out.push(raw);
    }
    return out;
}
export function parseVcards(text) {
    const cards = [];
    let current = null;
    for (const line of unfold(text)) {
        const upper = line.toUpperCase();
        if (upper.startsWith('BEGIN:VCARD')) {
            current = { first_name: '' };
            continue;
        }
        if (upper.startsWith('END:VCARD')) {
            if (current && current.first_name.trim())
                cards.push(current);
            current = null;
            continue;
        }
        if (!current)
            continue;
        const colon = line.indexOf(':');
        if (colon === -1)
            continue;
        const key = line.slice(0, colon).toUpperCase().split(';')[0];
        const value = unescape(line.slice(colon + 1)).trim();
        if (!value)
            continue;
        switch (key) {
            case 'N': {
                const [last, first] = value.split(';');
                if (first)
                    current.first_name = first.trim();
                if (last)
                    current.last_name = last.trim();
                break;
            }
            case 'FN': {
                if (!current.first_name) {
                    const parts = value.split(/\s+/);
                    current.first_name = parts[0];
                    if (parts.length > 1)
                        current.last_name = parts.slice(1).join(' ');
                }
                break;
            }
            case 'TEL':
                if (!current.phone)
                    current.phone = value;
                break;
            case 'EMAIL':
                if (!current.email)
                    current.email = value;
                break;
            case 'NICKNAME':
                current.nickname = value;
                break;
            case 'BDAY': {
                const match = value.match(/(\d{4})-?(\d{2})-?(\d{2})/);
                if (match)
                    current.birthday = `${match[1]}-${match[2]}-${match[3]}`;
                break;
            }
            case 'TITLE':
                current.job = value;
                break;
            case 'ORG':
                current.company = value.split(';')[0].trim();
                break;
            case 'ADR': {
                // ADR is ;-separated: po;ext;street;locality;region;postcode;country
                const parts = value.split(';');
                if (parts[3])
                    current.city = parts[3].trim();
                break;
            }
            case 'URL': {
                current.links = [...(current.links ?? []), { label: 'link', url: value }];
                break;
            }
            case 'NOTE':
                current.notes = value;
                break;
            default:
                break;
        }
    }
    return cards;
}
export async function importVcards(text) {
    const cards = parseVcards(text);
    const existing = await db.contact.toArray();
    const seen = new Set(existing
        .filter((c) => !c.deleted)
        .map((c) => `${c.first_name} ${c.last_name ?? ''}`.trim().toLowerCase()));
    let added = 0;
    let skipped = 0;
    for (const card of cards) {
        const key = `${card.first_name} ${card.last_name ?? ''}`.trim().toLowerCase();
        if (seen.has(key)) {
            skipped += 1;
            continue;
        }
        seen.add(key);
        await saveContact(blankContact({ ...card, met_date: null, circle: 'acquaintances', tags: ['imported'] }), true);
        added += 1;
    }
    return { added, skipped };
}
