import { db } from './db';

// Local-only app settings (never synced): my own profile for
// commonalities/warmth, and the strict-private toggle.

export type MyProfile = {
  name: string;
  city: string;
  interests: string[];
  /** What I want my network to help with: "Find a mentor", "Explore fintech"… */
  goals: string[];
};

const EMPTY_PROFILE: MyProfile = { name: '', city: '', interests: [], goals: [] };

const PROFILE_KEY = 'profile';
const STRICT_LOCAL_KEY = 'strict_local';

export async function getProfile(): Promise<MyProfile> {
  const row = await db.meta.get(PROFILE_KEY);
  if (!row) return EMPTY_PROFILE;
  try {
    return { ...EMPTY_PROFILE, ...JSON.parse(row.value) };
  } catch {
    return EMPTY_PROFILE;
  }
}

export async function setProfile(profile: MyProfile): Promise<void> {
  await db.meta.put({ key: PROFILE_KEY, value: JSON.stringify(profile) });
}

/** Strict private mode: sync UI disabled, data never leaves the device. */
export async function getStrictLocal(): Promise<boolean> {
  const row = await db.meta.get(STRICT_LOCAL_KEY);
  return row?.value === 'true';
}

export async function setStrictLocal(on: boolean): Promise<void> {
  await db.meta.put({ key: STRICT_LOCAL_KEY, value: on ? 'true' : 'false' });
}
