export interface SupabaseEnvConfig {
  url: string;
  publishableKey: string;
  isConfigured: boolean;
  missingVars: string[];
}

function readViteEnv(): Record<string, string | undefined> {
  const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
  return meta?.env ?? {};
}

export function getSupabaseEnvConfig(): SupabaseEnvConfig {
  const env = readViteEnv();
  const url = (env.VITE_SUPABASE_URL ?? '').trim();
  const publishableKey = (
    env.VITE_SUPABASE_PUBLISHABLE_KEY ??
    env.VITE_SUPABASE_ANON_KEY ??
    ''
  ).trim();

  const missingVars: string[] = [];
  if (!url) missingVars.push('VITE_SUPABASE_URL');
  if (!publishableKey) missingVars.push('VITE_SUPABASE_PUBLISHABLE_KEY');

  const isValidUrl = /^https?:\/\/.+/i.test(url);

  return {
    url,
    publishableKey,
    isConfigured: Boolean(url && publishableKey && isValidUrl),
    missingVars,
  };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseEnvConfig().isConfigured;
}

