import { createClient } from '@supabase/supabase-js';

// Same Supabase project ("mapso") the website reads. The publishable key is public and
// read-only; access is limited by row-level security. The app never signs anyone in.
const SUPABASE_URL = 'https://tfpmjybkehqacumxiyux.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_EgQq1GB1kKq-E7iSUcmn6w_83mHI1yh';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

export const CURRENT_SEASON = '2026-27';
