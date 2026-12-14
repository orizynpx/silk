import { createClient as createSupabaseClient } from '@supabase/supabase-js'

// ponytail: uses secret key server-side; switch to custom-signed JWTs if browser RLS needed later
export function createClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false } }
  )
}
