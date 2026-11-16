import { describe, it } from 'node:test';
import { expect } from './expect.js';
import { parseVcards } from '../js/lib/vcard.js';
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
        expect(lea.links).toEqual([{ label: 'link', url: 'https://linkedin.com/in/lea' }]);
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
});
