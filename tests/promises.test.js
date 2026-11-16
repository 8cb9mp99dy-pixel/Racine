import { describe, it } from 'node:test';
import { expect } from './expect.js';
import { detectPromises } from '../js/lib/logic/promises.js';
describe('detectPromises', () => {
    it('catches English commitments', () => {
        expect(detectPromises('Great chat. I need to send him the deck.')).toEqual([
            'I need to send him the deck.',
        ]);
    });
    it('catches French commitments', () => {
        expect(detectPromises("Super soirée. Il faut que je lui envoie l'article.")).toEqual([
            "Il faut que je lui envoie l'article.",
        ]);
    });
    it('catches French phrases that start or end on an accented letter', () => {
        expect(detectPromises('Penser à lui envoyer le lien.')).toEqual(['Penser à lui envoyer le lien.']);
        expect(detectPromises('À faire : appeler Marc')).toEqual(['À faire : appeler Marc']);
        expect(detectPromises('Je dois penser a lui écrire.')).toHaveLength(1);
    });
    it('does not mistake a longer word for "penser à"', () => {
        expect(detectPromises('Il aime dépenser à Paris.')).toEqual([]);
    });
    it('ignores plain notes', () => {
        expect(detectPromises('He works in fintech and lives in Berlin.')).toEqual([]);
    });
    it('returns each committing sentence', () => {
        const hits = detectPromises('I should call her. She likes climbing. Don\'t forget to reply.');
        expect(hits).toHaveLength(2);
    });
    it('handles empty input', () => {
        expect(detectPromises('')).toEqual([]);
    });
});
