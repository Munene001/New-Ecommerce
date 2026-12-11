import { createServerClient } from '@supabase/ssr'
import { cookies, headers } from 'next/headers'
import { cookieDomainFor } from '@/lib/auth/cookieDomain'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
const isProduction = process.env.NODE_ENV === 'production'

export async function createSupabaseServerClient() {
  const cookieStore = await cookies()
  // .paziatech.co.ke on PaziaTech hosts (as before); host-only on a custom domain.
  const cookieDomain = cookieDomainFor((await headers()).get('host'))

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set({
              name,
              value,
              ...options,
              domain: cookieDomain,
              secure: isProduction,
              sameSite: 'lax',
              path: '/',
            })
          })
        } catch {
          // Ignored when called from Server Component context
        }
      },
    },
  })
}