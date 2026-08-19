# Supabase setup (do this only when you want phone ↔ laptop sync)

Racine is fully usable without any of this. Everything you enter before
connecting is queued locally and uploads the moment you sign in.

1. Create a project at [supabase.com](https://supabase.com) (free tier is plenty).
2. Open **SQL Editor** → paste the contents of `migrations/0001_init.sql` → **Run**.
   It creates the six tables, RLS ownership policies, the `updated_at`
   triggers, and the indexes the sync layer pulls on.
3. **Authentication → Providers → Email**: leave "Email" enabled (magic link).
   Under **URL Configuration**, add the URL where you run the app
   (e.g. `http://localhost:5173` and your deployed URL) to *Redirect URLs*.
4. Optional but recommended for instant cross-device updates:
   **Database → Replication → `supabase_realtime`** → add the six tables.
5. In the app: **Review → Settings → Cloud sync**, paste the **Project URL**
   and the **anon public** key (Project Settings → API), press *Save config*,
   then enter your email and press *Send magic link*. Open the link on the
   same device.

That's it. The anon key is safe to keep in the app — RLS is what protects the
data, and every policy is `auth.uid() = user_id`.
