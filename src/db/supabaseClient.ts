import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;
let lastSchemaCheckAt = 0;
let lastSchemaReady = false;
let lastCheckMessage = 'Checking Supabase connection...';

export function getSupabaseConfig(): { url: string; key: string; hasServiceRole: boolean } | null {
  const url = (process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const pubKey = (process.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
  const key = serviceKey || pubKey;
  if (!url || !key) return null;
  return { url, key, hasServiceRole: Boolean(serviceKey) };
}

export function getServerSupabase(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  if (!cachedClient) {
    cachedClient = createClient(cfg.url, cfg.key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedClient;
}

export async function checkSupabaseStatus(force = false): Promise<{
  configured: boolean;
  schemaReady: boolean;
  hasServiceRole: boolean;
  url: string | null;
  message: string;
}> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return {
      configured: false,
      schemaReady: false,
      hasServiceRole: false,
      url: null,
      message: 'VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY is not configured.',
    };
  }

  const now = Date.now();
  if (!force && now - lastSchemaCheckAt < 10000) {
    return {
      configured: true,
      schemaReady: lastSchemaReady,
      hasServiceRole: cfg.hasServiceRole,
      url: cfg.url,
      message: lastCheckMessage,
    };
  }

  const client = getServerSupabase()!;
  try {
    const { error } = await client.from('departments').select('id').limit(1);
    lastSchemaCheckAt = now;
    if (error) {
      lastSchemaReady = false;
      lastCheckMessage = error.message;
    } else {
      lastSchemaReady = true;
      lastCheckMessage = 'Connected to Supabase PostgreSQL.';
    }
  } catch (err: unknown) {
    lastSchemaCheckAt = now;
    lastSchemaReady = false;
    lastCheckMessage = err instanceof Error ? err.message : 'Unable to reach Supabase.';
  }

  return {
    configured: true,
    schemaReady: lastSchemaReady,
    hasServiceRole: cfg.hasServiceRole,
    url: cfg.url,
    message: lastCheckMessage,
  };
}
