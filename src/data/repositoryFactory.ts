import type { ISanabelRepository } from './repositories/interfaces';
import { MockSanabelRepository } from './mock/mockRepository';
import { getDataSourceMode, getSupabaseConfig } from './supabase/config';
import { SupabaseSanabelRepository } from './supabase/supabaseRepository';

let instance: ISanabelRepository | null = null;

export function getSanabelRepository(): ISanabelRepository {
  if (instance) return instance;

  const mode = getDataSourceMode();
  if (mode === 'supabase' && getSupabaseConfig().isConfigured) {
    instance = new SupabaseSanabelRepository();
  } else {
    instance = new MockSanabelRepository();
  }
  return instance;
}
