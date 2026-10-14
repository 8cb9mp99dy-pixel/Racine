import type { ContactRow, InteractionRow } from '../db';
import { formatDate } from '../dates';

export type QuizQuestion = { question: string; answer: string };

/** "Test yourself before you see them" — built from what the file knows. */
export function buildQuiz(
  contact: ContactRow,
  interactions: InteractionRow[],
): QuizQuestion[] {
  const name = contact.nickname || contact.first_name;
  const out: QuizQuestion[] = [];

  if (contact.job || contact.company) {
    out.push({
      question: `What does ${name} do for a living?`,
      answer: [contact.job, contact.company].filter(Boolean).join(' at '),
    });
  }
  if (contact.city) {
    out.push({ question: `Where does ${name} live?`, answer: contact.city });
  }
  if (contact.met_place || contact.met_context) {
    out.push({
      question: `Where/how did you two meet?`,
      answer: [contact.met_place, contact.met_context].filter(Boolean).join(' — '),
    });
  }
  if (contact.birthday) {
    out.push({
      question: `When is ${name}'s birthday?`,
      // An unknown year is stored as 0000; show only the day and month then.
      answer: contact.birthday.startsWith('0000-')
        ? formatDate(`2000${contact.birthday.slice(4)}`).replace(/\s\d{4}$/, '')
        : formatDate(contact.birthday),
    });
  }
  if (contact.family_notes) {
    out.push({ question: `What do you know about ${name}'s family?`, answer: contact.family_notes });
  }
  if (contact.interests.length > 0) {
    out.push({
      question: `Name ${Math.min(contact.interests.length, 3)} of ${name}'s interests.`,
      answer: contact.interests.slice(0, 5).join(', '),
    });
  }
  const last = interactions.find((i) => !i.planned && (i.summary || i.notes));
  if (last) {
    out.push({
      question: `What did you talk about last time (${formatDate(last.date)})?`,
      answer: last.summary || last.notes || '',
    });
  }
  return out;
}
