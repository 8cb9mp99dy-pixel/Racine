// Import from a phone's exported .vcf file (iPhone, Mac, iCloud, Android).
// Everything a card knows is kept: every phone number and email with its
// label, the photo, the address, social profiles, birthdays with or
// without a year. New people land in the Inbox, to be sorted one by one;
// someone you already have only gets the fields they were missing, so
// importing the same file twice never duplicates or overwrites anything.

import { blankContact } from './api.js';
import { db, withContactDefaults } from './db.js';
import { putRows } from '../store.js';
import { countries, searchCities } from './geo.js';
import { nowIso } from './id.js';

function unescapeValue(value) {
    return value.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\;/g, ';').replace(/\\\\/g, '\\');
}

/** Unfolds RFC-6350 continuations (a leading space or tab) and quoted-printable soft breaks. */
function unfold(text) {
    const out = [];
    let qpOpen = false;
    for (const raw of text.split(/\r\n|\r|\n/)) {
        if (qpOpen && out.length > 0) {
            out[out.length - 1] = out[out.length - 1].slice(0, -1) + raw;
        }
        else if (/^[ \t]/.test(raw) && out.length > 0)
            out[out.length - 1] += raw.slice(1);
        else
            out.push(raw);
        const last = out[out.length - 1];
        qpOpen = /QUOTED-PRINTABLE/i.test(last.slice(0, last.indexOf(':') + 1)) && last.endsWith('=');
    }
    return out;
}

function decodeQuotedPrintable(value) {
    const bytes = [];
    for (let i = 0; i < value.length; i++) {
        if (value[i] === '=' && /^[0-9A-F]{2}$/i.test(value.slice(i + 1, i + 3))) {
            bytes.push(parseInt(value.slice(i + 1, i + 3), 16));
            i += 2;
        }
        else
            bytes.push(...new TextEncoder().encode(value[i]));
    }
    return new TextDecoder().decode(new Uint8Array(bytes));
}

/** `item1.TEL;type=CELL;type=pref` → { name: 'TEL', group: 'item1', params: { type: ['cell','pref'] } } */
function parseKey(left) {
    const [head, ...rawParams] = left.split(';');
    const dot = head.indexOf('.');
    const group = dot >= 0 ? head.slice(0, dot).toLowerCase() : null;
    const name = (dot >= 0 ? head.slice(dot + 1) : head).toUpperCase();
    const params = {};
    for (const p of rawParams) {
        const eq = p.indexOf('=');
        // vCard 2.1 writes bare types: TEL;CELL;PREF
        const key = eq >= 0 ? p.slice(0, eq).toLowerCase() : 'type';
        const values = (eq >= 0 ? p.slice(eq + 1) : p).replace(/^"|"$/g, '').split(',').map((v) => v.toLowerCase());
        params[key] = [...(params[key] ?? []), ...values];
    }
    return { name, group, params };
}

const TYPE_LABELS = {
    cell: 'mobile',
    iphone: 'iPhone',
    mobile: 'mobile',
    home: 'home',
    work: 'work',
    main: 'main',
    other: 'other',
    fax: 'fax',
};

function labelFrom(params, apple) {
    if (apple)
        return apple.replace(/^_\$!<(.*)>!\$_$/, '$1').toLowerCase();
    const types = (params.type ?? []).filter((t) => t !== 'pref' && t !== 'voice' && t !== 'internet');
    for (const t of types)
        if (TYPE_LABELS[t])
            return TYPE_LABELS[t];
    return types[0] ?? '';
}

/**
 * Birthdays: 1994-03-08, 19940308, --0308, --03-08. Without a year it is
 * stored as 1604-MM-DD, Apple's own convention, which every date helper
 * here already reads as "no year" (no age shown).
 */
export function parseBirthday(value) {
    const v = value.trim();
    let m = v.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
    if (m)
        return `${m[1]}-${m[2]}-${m[3]}`;
    m = v.match(/^--(\d{2})-?(\d{2})/);
    if (m)
        return `1604-${m[1]}-${m[2]}`;
    return null;
}

const SOCIAL_HOSTS = [
    ['instagram', /instagram\.com/i],
    ['linkedin', /linkedin\.com/i],
    ['snapchat', /snapchat\.com/i],
    ['whatsapp', /wa\.me|whatsapp\.com/i],
];

function socialFromUrl(url) {
    for (const [kind, re] of SOCIAL_HOSTS)
        if (re.test(url))
            return kind;
    return null;
}

/** X-SOCIALPROFILE;type=instagram;x-user=lea:x-apple:lea → ['instagram', 'lea'] */
function socialProfile(params, value) {
    const type = (params.type ?? [])[0] ?? '';
    const user = (params['x-user'] ?? [])[0];
    const kind = SOCIAL_HOSTS.find(([k]) => type.includes(k))?.[0] ?? socialFromUrl(value);
    if (!kind)
        return null;
    let v = user || value.replace(/^x-apple:/i, '');
    if (!user && /^https?:/i.test(value))
        v = value;
    return [kind, v];
}

function countryCode(name) {
    if (!name)
        return null;
    const n = name.trim().toLowerCase();
    if (/^[a-z]{2}$/.test(n))
        return n.toUpperCase();
    const aliases = { usa: 'US', 'united states of america': 'US', uk: 'GB', england: 'GB', 'great britain': 'GB' };
    if (aliases[n])
        return aliases[n];
    return countries().find((c) => c.name.toLowerCase() === n)?.code ?? null;
}

function photoFrom(params, value) {
    const v = value.replace(/\s+/g, '');
    if (/^data:image\//i.test(v))
        return v;
    if (/^https?:/i.test(v))
        return null; // a link to a photo elsewhere: not fetched
    const encoding = (params.encoding ?? [])[0];
    if (encoding === 'b' || encoding === 'base64' || /^[A-Za-z0-9+/=]{100,}$/.test(v)) {
        const type = (params.type ?? []).find((t) => ['jpeg', 'jpg', 'png', 'gif', 'heic'].includes(t)) ?? 'jpeg';
        return `data:image/${type === 'jpg' ? 'jpeg' : type};base64,${v}`;
    }
    return null;
}

export function parseVcards(text) {
    const cards = [];
    let current = null;
    let labels = {};
    let pending = [];
    const finish = () => {
        // Apple puts a field's custom label on a sibling line of the same group.
        for (const { kind, group, params, value } of pending) {
            const label = labelFrom(params, group ? labels[group] : null);
            const list = kind === 'phone' ? current.phones : current.emails;
            const preferred = (params.type ?? []).includes('pref') || (params.pref ?? []).length > 0;
            if (!list.some((e) => e.value === value))
                list[preferred ? 'unshift' : 'push']({ label, value });
        }
        // Businesses saved in the phone (a restaurant, a plumber) are not people.
        if (!current.first_name.trim() || current.company_card)
            return;
        const card = { ...current, first_name: current.first_name.trim() };
        const [phone, ...extraPhones] = card.phones;
        const [email, ...extraEmails] = card.emails;
        card.phone = phone?.value ?? null;
        card.email = email?.value ?? null;
        card.extra_phones = extraPhones;
        card.extra_emails = extraEmails;
        delete card.phones;
        delete card.emails;
        delete card.company_card;
        if (!card.links.length)
            delete card.links;
        cards.push(card);
    };
    for (const line of unfold(text)) {
        const upper = line.toUpperCase();
        if (upper.startsWith('BEGIN:VCARD')) {
            current = { first_name: '', phones: [], emails: [], links: [], socials: {} };
            labels = {};
            pending = [];
            continue;
        }
        if (upper.startsWith('END:VCARD')) {
            if (current)
                finish();
            current = null;
            continue;
        }
        if (!current)
            continue;
        const colon = line.indexOf(':');
        if (colon === -1)
            continue;
        const { name, group, params } = parseKey(line.slice(0, colon));
        let rawValue = line.slice(colon + 1);
        if ((params.encoding ?? []).includes('quoted-printable'))
            rawValue = decodeQuotedPrintable(rawValue);
        if (name === 'PHOTO') {
            const photo = photoFrom(params, rawValue);
            if (photo)
                current.photo = photo;
            continue;
        }
        const value = unescapeValue(rawValue).trim();
        if (!value)
            continue;
        switch (name) {
            case 'N': {
                const parts = rawValue.split(';').map((p) => unescapeValue(p).trim());
                const [last, first, middle] = parts;
                if (first)
                    current.first_name = [first, middle].filter(Boolean).join(' ');
                if (last)
                    current.last_name = last;
                break;
            }
            case 'FN': {
                if (!current.first_name && value !== current.company) {
                    const parts = value.split(/\s+/);
                    current.first_name = parts[0];
                    if (parts.length > 1 && !current.last_name)
                        current.last_name = parts.slice(1).join(' ');
                }
                current.full_name = value;
                break;
            }
            case 'X-ABLABEL':
                if (group)
                    labels[group] = value;
                break;
            case 'TEL':
                pending.push({ kind: 'phone', group, params, value: value.replace(/^tel:/i, '') });
                break;
            case 'EMAIL':
                pending.push({ kind: 'email', group, params, value: value.replace(/^mailto:/i, '') });
                break;
            case 'NICKNAME':
                current.nickname = value;
                break;
            case 'BDAY': {
                const b = parseBirthday(value);
                if (b)
                    current.birthday = b;
                break;
            }
            case 'TITLE':
                current.job = value;
                break;
            case 'ORG': {
                const org = unescapeValue(rawValue.split(';')[0]).trim();
                if (org)
                    current.company = org;
                break;
            }
            case 'X-ABSHOWAS': {
                if (value.toUpperCase() === 'COMPANY')
                    current.company_card = true;
                break;
            }
            case 'ADR': {
                // po box ; extended ; street ; locality ; region ; postcode ; country
                const parts = rawValue.split(';').map((p) => unescapeValue(p).replace(/\n/g, ', ').trim());
                const [, ext, street, city, region, postcode, country] = parts;
                // Only a real street address: a bare city is already the city.
                if (!current.address && (street || postcode)) {
                    const address = [[street, ext].filter(Boolean).join(' '), [postcode, city].filter(Boolean).join(' '), region, country]
                        .filter(Boolean)
                        .join(', ');
                    if (address)
                        current.address = address;
                }
                if (city && !current.city)
                    current.city = city;
                if (country && !current.country)
                    current.country = countryCode(country);
                break;
            }
            case 'URL': {
                const kind = socialFromUrl(value);
                if (kind && !current.socials[kind])
                    current.socials[kind] = value;
                else
                    current.links.push({ label: 'link', url: value });
                break;
            }
            case 'X-SOCIALPROFILE': {
                const found = socialProfile(params, value);
                if (found && !current.socials[found[0]])
                    current.socials[found[0]] = found[1];
                break;
            }
            case 'IMPP': {
                const service = ((params['x-service-type'] ?? [])[0] ?? value.split(':')[0]).toLowerCase();
                const handle = value.replace(/^[a-z-]+:/i, '');
                for (const kind of ['whatsapp', 'snapchat', 'instagram'])
                    if (service.includes(kind) && !current.socials[kind])
                        current.socials[kind] = handle;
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

const nameKey = (c) => `${c.first_name} ${c.last_name ?? ''}`.trim().toLowerCase().replace(/\s+/g, ' ');

/** Shrinks a card's photo to the app's 256 px JPEG. Photos that will not decode are dropped. */
async function shrinkPhoto(dataUrl) {
    if (typeof document === 'undefined')
        return dataUrl;
    try {
        const { resizeToDataUrl } = await import('./media.js');
        const blob = await (await fetch(dataUrl)).blob();
        return await resizeToDataUrl(blob);
    }
    catch {
        return null;
    }
}

/** Puts an imported city on the globe when it is in the bundled list. */
async function placeCity(card) {
    if (!card.city)
        return;
    try {
        const matches = await searchCities(card.city, 20);
        const exact = matches.filter((c) => c.name.toLowerCase() === card.city.toLowerCase());
        const best = exact.find((c) => !card.country || c.country === card.country) ?? exact[0];
        if (best) {
            card.lat = best.lat;
            card.lng = best.lng;
            card.country = card.country ?? best.country;
        }
    }
    catch {
        // No city list (offline first run): the city stays as text.
    }
}

const FILLABLE = ['phone', 'email', 'birthday', 'nickname', 'job', 'company', 'address', 'city', 'country', 'lat', 'lng', 'photo'];

/**
 * Imports a .vcf. New people go to the Inbox (triage: 'inbox'); people you
 * already have (same name, inbox and set-aside ones included) only get
 * what they were missing. `source` marks where they came from.
 */
export async function importVcards(text, { source = 'vcard', onProgress } = {}) {
    const cards = parseVcards(text);
    const existing = (await db.contact.toArray()).filter((c) => !c.deleted).map(withContactDefaults);
    const byName = new Map(existing.map((c) => [nameKey(c), c]));
    const rows = [];
    let added = 0;
    let updated = 0;
    let skipped = 0;
    for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        onProgress?.(i + 1, cards.length);
        if (card.photo)
            card.photo = await shrinkPhoto(card.photo);
        await placeCity(card);
        const key = nameKey(card);
        const known = byName.get(key);
        if (known) {
            const patch = {};
            for (const field of FILLABLE)
                if (card[field] != null && (known[field] == null || known[field] === ''))
                    patch[field] = card[field];
            const socials = { ...card.socials, ...known.socials };
            if (Object.keys(socials).length !== Object.keys(known.socials).length)
                patch.socials = socials;
            const morePhones = (card.extra_phones ?? []).filter((p) => p.value !== known.phone && !known.extra_phones.some((e) => e.value === p.value));
            if (morePhones.length)
                patch.extra_phones = [...known.extra_phones, ...morePhones];
            const moreEmails = (card.extra_emails ?? []).filter((p) => p.value !== known.email && !known.extra_emails.some((e) => e.value === p.value));
            if (moreEmails.length)
                patch.extra_emails = [...known.extra_emails, ...moreEmails];
            if (Object.keys(patch).length) {
                const row = { ...known, ...patch, updated_at: nowIso() };
                rows.push(row);
                byName.set(key, row);
                updated += 1;
            }
            else
                skipped += 1;
            continue;
        }
        const { full_name: _full, ...fields } = card;
        const row = blankContact({
            ...fields,
            met_date: null,
            circle: 'acquaintances',
            triage: 'inbox',
            imported_from: source,
        });
        rows.push(row);
        byName.set(key, row);
        added += 1;
    }
    putRows('contact', rows);
    return { added, updated, skipped };
}
