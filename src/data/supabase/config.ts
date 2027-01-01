import type { DataSourceMode } from '../../domain/models/types';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  isConfigured: boolean;
}

export function getDataSourceMode(): DataSourceMode {
  const raw = (import.meta.env.VITE_DATA_SOURCE as string | undefined)
    ?.trim()
    .toLowerCase();
  return raw === 'supabase' ? 'supabase' : 'mock';
}

export function getSupabaseConfig(): SupabaseConfig {
  const url = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '').trim();
  const anonKey = (
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? ''
  ).trim();
  return {
    url,
    anonKey,
    isConfigured: url.length > 0 && anonKey.length > 0,
  };
}
