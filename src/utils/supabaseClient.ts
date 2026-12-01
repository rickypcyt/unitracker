import { createClient } from '@supabase/supabase-js'

const supabaseUrl = (import.meta.env as Record<string, string>)['VITE_SUPABASE_URL']!
const supabaseAnonKey = (import.meta.env as Record<string, string>)['VITE_SUPABASE_ANON_KEY']!

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: {
    // No global Content-Type: it overrode the multipart/form-data of Storage
    // uploads, so avatars were saved as "application/json" files containing the
    // raw multipart body (broken images; rejected by image-only buckets).
    // PostgREST, Auth and Functions each set their own Content-Type.
    headers: {
      'Accept': 'application/json',
      'Prefer': 'return=representation'
    }
  }
})
