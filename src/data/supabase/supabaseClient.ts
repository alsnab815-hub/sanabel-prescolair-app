import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from './config';

let client: SupabaseClient | null = null;

/**
 * عميل Supabase للواجهة الأمامية.
 * يستخدم حصراً المفتاح العام (VITE_SUPABASE_ANON_KEY) مع RLS في قاعدة البيانات.
 * يمنع وضع أي service_role key في الواجهة الأمامية.
 */
export function getSupabaseClient(): SupabaseClient {
  if (client) return client;
  const cfg = getSupabaseConfig();
  if (!cfg.isConfigured) {
    throw new Error(
      'إعدادات Supabase غير مضبوطة بعد. يرجى توفير VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY.'
    );
  }
  client = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return client;
}
