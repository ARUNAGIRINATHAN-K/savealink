import { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient } from '../utils/supabase';

export function formatSupabaseError(error: unknown, fallbackMessage: string): Error {
  if (typeof import.meta !== 'undefined' && (import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
    console.error('[Savealink Cloud]', error);
  }

  if (error && typeof error === 'object') {
    const errObj = error as { message?: string; code?: string; status?: number };
    const msg = (errObj.message ?? '').toLowerCase();
    if (msg.includes('failed to fetch') || msg.includes('network') || msg.includes('fetch')) {
      return new Error('Unable to reach cloud database. Working in offline cache mode.');
    }
    if (errObj.code === '23505') {
      return new Error('A record with this value already exists.');
    }
    if (errObj.code === '42501' || errObj.status === 401 || errObj.status === 403) {
      return new Error(
        'Cloud database permission error. Verify your Supabase anon policies and publishable key.'
      );
    }
    if (errObj.code === 'PGRST116') {
      return new Error('Requested record was not found.');
    }
  }

  return new Error(fallbackMessage);
}

export function requireSupabaseClient(client?: SupabaseClient | null): SupabaseClient {
  const resolved = client ?? getSupabaseClient();
  if (!resolved) {
    throw new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.'
    );
  }
  return resolved;
}

export function toIsoString(epochMs: number): string {
  return new Date(epochMs).toISOString();
}

export function toEpochMs(iso: string | null | undefined, fallback = Date.now()): number {
  if (!iso) return fallback;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? fallback : parsed;
}

