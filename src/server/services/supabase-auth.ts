export interface PublicSupabaseConfig {
  enabled: boolean;
  url: string | null;
  anonKey: string | null;
  origin: string | null;
}

export interface VerifiedSupabaseUser {
  id: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  provider?: string;
}

/**
 * Resolve apenas a configuração pública do Supabase Auth a partir de variáveis de ambiente.
 * Nunca expõe chaves privadas (como service_role) ou credenciais de banco.
 */
export function getPublicSupabaseConfig(): PublicSupabaseConfig {
  const rawUrl = process.env['SUPABASE_URL']?.trim() || '';
  const anonKey = process.env['SUPABASE_ANON_KEY']?.trim() || '';

  if (!rawUrl || !anonKey) {
    return { enabled: false, url: null, anonKey: null, origin: null };
  }

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
      return { enabled: false, url: null, anonKey: null, origin: null };
    }
    const origin = parsed.origin;
    return {
      enabled: true,
      url: origin,
      anonKey,
      origin,
    };
  } catch {
    return { enabled: false, url: null, anonKey: null, origin: null };
  }
}

/**
 * Valida o access_token do Supabase diretamente no endpoint /auth/v1/user
 * da instância configurada em SUPABASE_URL (suporta HS256/RS256/ES256 e revogação).
 */
export async function verifySupabaseAccessToken(
  accessToken: string
): Promise<VerifiedSupabaseUser | null> {
  const config = getPublicSupabaseConfig();
  if (!config.enabled || !config.origin || !config.anonKey) {
    return null;
  }

  const trimmed = typeof accessToken === 'string' ? accessToken.trim() : '';
  if (!trimmed || trimmed.length > 8192) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`${config.origin}/auth/v1/user`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${trimmed}`,
        apikey: config.anonKey,
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      return null;
    }

    const data = (await res.json()) as {
      id?: string;
      email?: string;
      email_confirmed_at?: string | null;
      confirmed_at?: string | null;
      user_metadata?: { full_name?: string; name?: string; email_verified?: boolean };
      app_metadata?: { provider?: string };
    };

    const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
    if (!data.id || !email || !email.includes('@')) {
      return null;
    }

    const emailVerified = Boolean(
      data.email_confirmed_at ||
        data.confirmed_at ||
        data.user_metadata?.email_verified === true
    );

    if (!emailVerified) {
      return null;
    }

    const fullName =
      typeof data.user_metadata?.full_name === 'string'
        ? data.user_metadata.full_name.trim()
        : typeof data.user_metadata?.name === 'string'
          ? data.user_metadata.name.trim()
          : undefined;

    return {
      id: data.id,
      email,
      emailVerified: true,
      name: fullName,
      provider:
        typeof data.app_metadata?.provider === 'string'
          ? data.app_metadata.provider
          : undefined,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
