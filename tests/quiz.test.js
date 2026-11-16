import { describe, it } from 'node:test';
import { expect } from './expect.js';
import { buildQuiz } from '../js/lib/logic/quiz.js';
import { makeContact } from './test-utils.js';
describe('buildQuiz', () => {
    it('formats the birthday answer for people, not as an ISO date', () => {
        const quiz = buildQuiz(makeContact({ first_name: 'Marc', birthday: '1966-09-14' }), []);
        expect(quiz.find((q) => q.question.includes('birthday'))?.answer).toBe('14 Sept 1966');
    });
    it('shows only day and month when the year is unknown', () => {
        const quiz = buildQuiz(makeContact({ first_name: 'Marc', birthday: '0000-09-14' }), []);
        expect(quiz.find((q) => q.question.includes('birthday'))?.answer).toBe('14 Sept');
    });
    it('asks nothing it cannot answer', () => {
        expect(buildQuiz(makeContact(), [])).toEqual([]);
    });
});
