import Dexie, { type Table } from 'dexie';
import type { OutboxRow } from './sync/types';

export type Circle = 'family' | 'friends' | 'work' | 'acquaintances';
export type LinkType =
  | 'direct'
  | 'trusted'
  | 'mentor'
  | 'ex_colleague'
  | 'prospect'
  | 'to_introduce';
export type Energy = 'professional' | 'friendly' | 'casual' | 'close' | 'nurture';
export type Pipeline = 'met' | 'follow_up' | 'in_discussion' | 'opportunity' | 'established';
export type GoalType = 'see_again' | 'become_friends' | 'collaborate' | 'keep_in_touch';
export type Privacy = 'normal' | 'private' | 'sensitive';

/** What someone does with their days — not everyone has a job title. */
export type Occupation =
  | 'employed'
  | 'self_employed'
  | 'student'
  | 'unemployed'
  | 'retired'
  | 'minor'
  | 'other';

/** Which kind of school, when the occupation is student or minor. */
export type EducationLevel =
  | 'primary'
  | 'middle_school'
  | 'high_school'
  | 'university'
  | 'vocational'
  | 'other';

/** How a family member is related to me. */
export type FamilyRole =
  | 'parent'
  | 'sibling'
  | 'child'
  | 'grandparent'
  | 'grandchild'
  | 'partner'
  | 'aunt_uncle'
  | 'niece_nephew'
  | 'cousin'
  | 'in_law'
  | 'other';

export type ContactLink = { label: string; url: string };
export type Gift = {
  direction: 'given' | 'received';
  what: string;
  date: string; // YYYY-MM-DD
  occasion?: string;
};

export type ContactRow = {
  id: string;
  user_id?: string;
  created_at: string;
  updated_at: string;
  deleted: boolean;
  first_name: string;
  last_name: string | null;
  nickname: string | null;
  photo: string | null; // small data-URL, resized on capture
  phone: string | null;
  email: string | null;
  birthday: string | null; // YYYY-MM-DD, or 0000-MM-DD when year unknown
  circle: Circle;
  family_role: FamilyRole | null; // only meaningful when circle = family
  tags: string[];
  interests: string[];
  occupation: Occupation | null;
  job: string | null;
  company: string | null;
  education: string | null; // school/university name
  education_level: EducationLevel | null;
  family_notes: string | null;
  city: string | null;
  country: string | null; // ISO 3166-1 alpha-2
  lat: number | null;
  lng: number | null;
  origin_city: string | null;
  origin_country: string | null;
  origin_lat: number | null;
  origin_lng: number | null;
  met_date: string | null; // YYYY-MM-DD
  met_place: string | null;
  met_context: string | null;
  introduced_by: string | null; // free text
  links: ContactLink[];
  link_type: LinkType | null;
  energy: Energy | null;
  goal_type: GoalType | null;
  goal: string | null;
  frequency_days: number | null; // desired contact cadence; null = default for circle
  pipeline: Pipeline | null;
  last_topic: string | null;
  notes: string | null;
  gifts: Gift[];
  gift_notes: string | null; // sizes, allergies, ideas
  privacy: Privacy;
  to_meet_again: boolean; // "met briefly, worth meeting again"
  /**
   * Someone who has passed away. Their file stays complete and editable —
   * only the nudging stops, and dates become remembrance rather than
   * follow-up.
   */
  deceased: boolean;
  deceased_date: string | null; // YYYY-MM-DD, optional
};

export type InteractionType =
  | 'call'
  | 'message'
  | 'coffee'
  | 'meetup'
  | 'event'
  | 'gift'
  | 'milestone'
  | 'other';

export type InteractionRow = {
  id: string;
  user_id?: string;
  created_at: string;
  updated_at: string;
  deleted: boolean;
  contact_id: string;
  date: string; // ISO datetime
  type: InteractionType;
  direction: 'me' | 'them' | 'mutual'; // who initiated
  summary: string | null; // last memorable topic
  notes: string | null;
  needs_reply: boolean; // awaiting their answer
  planned: boolean; // future item on the relational agenda
};

export type ReminderKind =
  | 'follow_up'
  | 'promise'
  | 'birthday'
  | 'ritual'
  | 'manual'
  | 'post_intro';

export type ReminderRow = {
  id: string;
  user_id?: string;
  created_at: string;
  updated_at: string;
  deleted: boolean;
  contact_id: string | null;
  title: string;
  due_date: string; // YYYY-MM-DD
  done: boolean;
  done_at: string | null;
  kind: ReminderKind;
  repeat_days: number | null; // ritual cadence; re-arms on completion
  source: string | null; // e.g. the note sentence a promise was detected in
};

export type OpportunityRow = {
  id: string;
  user_id?: string;
  created_at: string;
  updated_at: string;
  deleted: boolean;
  contact_id: string;
  title: string;
  opp_type: 'job' | 'mission' | 'investment' | 'partnership' | 'advice' | 'client';
  status: 'open' | 'active' | 'won' | 'lost';
  notes: string | null;
};

export type ConnectionRow = {
  id: string;
  user_id?: string;
  created_at: string;
  updated_at: string;
  deleted: boolean;
  contact_a: string;
  contact_b: string;
  kind: 'know_each_other' | 'introduced' | 'family' | 'colleagues';
  notes: string | null;
  intro_date: string | null; // set when kind = introduced (I made the intro)
  followed_up: boolean; // post-intro: asked whether it was useful
};

export type ValueLogRow = {
  id: string;
  user_id?: string;
  created_at: string;
  updated_at: string;
  deleted: boolean;
  contact_id: string;
  direction: 'given' | 'received';
  what: string;
  date: string; // YYYY-MM-DD
};

export type MetaRow = { key: string; value: string };

/**
 * Rows created by an older version (or pulled from Supabase before a
 * column existed) can be missing newer fields. Everything that reads a
 * contact goes through this, so screens never have to guard for undefined.
 */
export function withContactDefaults(row: ContactRow): ContactRow {
  return {
    ...row,
    family_role: row.family_role ?? null,
    occupation: row.occupation ?? null,
    education_level: row.education_level ?? null,
    phone: row.phone ?? null,
    email: row.email ?? null,
    deceased: row.deceased ?? false,
    deceased_date: row.deceased_date ?? null,
    tags: row.tags ?? [],
    interests: row.interests ?? [],
    links: row.links ?? [],
    gifts: row.gifts ?? [],
    privacy: row.privacy ?? 'normal',
    to_meet_again: row.to_meet_again ?? false,
  };
}

class RacineDB extends Dexie {
  contact!: Table<ContactRow, string>;
  interaction!: Table<InteractionRow, string>;
  reminder!: Table<ReminderRow, string>;
  opportunity!: Table<OpportunityRow, string>;
  connection!: Table<ConnectionRow, string>;
  value_log!: Table<ValueLogRow, string>;
  outbox!: Table<OutboxRow, number>;
  meta!: Table<MetaRow, string>;

  constructor() {
    super('racine');
    // Booleans (deleted, done, …) cannot be IndexedDB index keys — they are
    // filtered client-side instead.
    this.version(1).stores({
      contact: 'id, updated_at, circle',
      interaction: 'id, contact_id, date, updated_at',
      reminder: 'id, contact_id, due_date, updated_at',
      opportunity: 'id, contact_id, updated_at',
      connection: 'id, contact_a, contact_b, updated_at',
      value_log: 'id, contact_id, updated_at',
      outbox: '++id, [table_name+row_id], created_at',
      meta: 'key',
    });
  }
}

export const db = new RacineDB();
