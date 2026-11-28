import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseEnvConfig } from './env';

let cachedClient: SupabaseClient | null = null;
let cachedKeySignature = '';

/**
 * Returns the shared Supabase client singleton when VITE_SUPABASE_URL and
 * VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY) are configured.
 * Returns null when unconfigured so the app can fall back to local Dexie cache.
 */
export function getSupabaseClient(): SupabaseClient | null {
  const config = getSupabaseEnvConfig();
  if (!config.isConfigured) {
    return null;
  }

  const signature = `${config.url}::${config.publishableKey}`;
  if (!cachedClient || cachedKeySignature !== signature) {
    cachedClient = createClient(config.url, config.publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    cachedKeySignature = signature;
  }

  return cachedClient;
}

export const supabase = getSupabaseClient();

