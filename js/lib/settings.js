import { db } from './db.js';
const EMPTY_PROFILE = { name: '', city: '', interests: [], goals: [] };
const PROFILE_KEY = 'profile';
const STRICT_LOCAL_KEY = 'strict_local';
export async function getProfile() {
    const row = await db.meta.get(PROFILE_KEY);
    if (!row)
        return EMPTY_PROFILE;
    try {
        return { ...EMPTY_PROFILE, ...JSON.parse(row.value) };
    }
    catch {
        return EMPTY_PROFILE;
    }
}
export async function setProfile(profile) {
    await db.meta.put({ key: PROFILE_KEY, value: JSON.stringify(profile) });
}
/** Strict private mode: sync UI disabled, data never leaves the device. */
export async function getStrictLocal() {
    const row = await db.meta.get(STRICT_LOCAL_KEY);
    return row?.value === 'true';
}
export async function setStrictLocal(on) {
    await db.meta.put({ key: STRICT_LOCAL_KEY, value: on ? 'true' : 'false' });
}
