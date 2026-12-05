import { describe, it } from 'node:test';
import { expect } from './expect.js';
import { parseBirthday, parseVcards } from '../js/lib/vcard.js';
const CARD = `BEGIN:VCARD
VERSION:3.0
N:Bernard;Léa;;;
FN:Léa Bernard
NICKNAME:Lili
BDAY:1994-03-08
TITLE:Product designer
ORG:Doctolib;Design
ADR;TYPE=HOME:;;12 rue des Lilas;Paris;;75011;France
URL:https://linkedin.com/in/lea
NOTE:Met at the climbing gym
END:VCARD
BEGIN:VCARD
VERSION:3.0
FN:Tomás Silva
END:VCARD`;
describe('parseVcards', () => {
    it('reads the fields it knows', () => {
        const [lea] = parseVcards(CARD);
        expect(lea.first_name).toBe('Léa');
        expect(lea.last_name).toBe('Bernard');
        expect(lea.nickname).toBe('Lili');
        expect(lea.birthday).toBe('1994-03-08');
        expect(lea.job).toBe('Product designer');
        expect(lea.company).toBe('Doctolib');
        expect(lea.city).toBe('Paris');
        expect(lea.socials).toEqual({ linkedin: 'https://linkedin.com/in/lea' });
        expect(lea.address).toBe('12 rue des Lilas, 75011 Paris, France');
        expect(lea.country).toBe('FR');
        expect(lea.notes).toBe('Met at the climbing gym');
    });
    it('falls back to FN when there is no structured name', () => {
        const [, tomas] = parseVcards(CARD);
        expect(tomas.first_name).toBe('Tomás');
        expect(tomas.last_name).toBe('Silva');
    });
    it('unfolds continuation lines', () => {
        // Only the single fold space is removed, per RFC 6350.
        const folded = 'BEGIN:VCARD\nFN:Anna\nNOTE:A very long\n  note\nEND:VCARD';
        expect(parseVcards(folded)[0].notes).toBe('A very long note');
    });
    it('skips cards with no name', () => {
        expect(parseVcards('BEGIN:VCARD\nORG:Acme\nEND:VCARD')).toEqual([]);
    });
    it('handles empty input', () => {
        expect(parseVcards('')).toEqual([]);
    });
    it('keeps every phone and email, preferred first, with their labels', () => {
        const [c] = parseVcards(`BEGIN:VCARD
VERSION:3.0
N:Doe;Jane;;;
item1.TEL;type=pref:+33 6 11 22 33 44
item1.X-ABLabel:_$!<Mobile>!$_
TEL;type=WORK:+33 1 40 00 00 00
TEL;type=HOME;type=pref:+33 1 45 00 00 00
EMAIL;type=INTERNET;type=HOME:jane@home.example
EMAIL;type=INTERNET;type=WORK;type=pref:jane@work.example
END:VCARD`);
        expect(c.phone).toBe('+33 1 45 00 00 00');
        expect(c.extra_phones.map((p) => p.value)).toEqual(['+33 6 11 22 33 44', '+33 1 40 00 00 00']);
        expect(c.extra_phones[0].label).toBe('mobile');
        expect(c.email).toBe('jane@work.example');
        expect(c.extra_emails).toEqual([{ label: 'home', value: 'jane@home.example' }]);
    });
    it('reads social profiles, IMPP and a base64 photo', () => {
        const photo = 'A'.repeat(120);
        const [c] = parseVcards(`BEGIN:VCARD
VERSION:3.0
FN:Sam Lee
X-SOCIALPROFILE;type=instagram;x-user=samlee:x-apple:samlee
X-SOCIALPROFILE;type=snapchat:x-apple:sam.snap
IMPP;X-SERVICE-TYPE=WhatsApp:x-apple:+447700900123
PHOTO;ENCODING=b;TYPE=JPEG:${photo}
END:VCARD`);
        expect(c.socials).toEqual({ instagram: 'samlee', snapchat: 'sam.snap', whatsapp: '+447700900123' });
        expect(c.photo).toBe(`data:image/jpeg;base64,${photo}`);
    });
    it('decodes quoted-printable names (Android exports)', () => {
        const [c] = parseVcards('BEGIN:VCARD\nVERSION:2.1\nN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:M=C3=BCller;J=C3=\n=BCrgen;;;\nEND:VCARD');
        expect(c.first_name).toBe('Jürgen');
        expect(c.last_name).toBe('Müller');
    });
    it('skips business cards', () => {
        expect(parseVcards('BEGIN:VCARD\nFN:Pizza Roma\nORG:Pizza Roma\nX-ABShowAs:COMPANY\nEND:VCARD')).toEqual([]);
    });
});

describe('parseBirthday', () => {
    it('reads full dates and dates without a year', () => {
        expect(parseBirthday('1994-03-08')).toBe('1994-03-08');
        expect(parseBirthday('19940308')).toBe('1994-03-08');
        expect(parseBirthday('--0308')).toBe('1604-03-08');
        expect(parseBirthday('--03-08')).toBe('1604-03-08');
        expect(parseBirthday('soon')).toBeNull();
    });
});
