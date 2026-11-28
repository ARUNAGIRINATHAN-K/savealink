export interface SupabaseEnvConfig {
  url: string;
  publishableKey: string;
  isConfigured: boolean;
  missingVars: string[];
}

export function getSupabaseEnvConfig(): SupabaseEnvConfig {
  // Direct static property access is required so Vite injects VITE_* env vars at build time.
  const url = (import.meta.env?.VITE_SUPABASE_URL ?? '').trim();
  const publishableKey = (
    import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY ??
    import.meta.env?.VITE_SUPABASE_ANON_KEY ??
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
