import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        },
      },
    }
  );
}

// The signed-in user ({ id, email }) from the verified session JWT.
// getClaims() checks the token's signature locally against the project's
// JWKS (cached), so — unlike getUser() — it needs no round trip to the Auth
// server. While the project still signs with the legacy shared secret it
// falls back to a getUser() call, so it is never less safe than getUser().
// Same `{ data: { user }, error }` shape as getUser(), for drop-in use.
export async function getAuthUser(supabase) {
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) {
    return { data: { user: null }, error: error || new Error('No session') };
  }
  return {
    data: { user: { id: claims.sub, email: claims.email || null } },
    error: null,
  };
}
