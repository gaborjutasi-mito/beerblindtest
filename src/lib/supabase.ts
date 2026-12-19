import { createClient } from '@supabase/supabase-js'

// Accept the URL with or without a trailing /rest/v1 or slash, as copied from the dashboard
const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const url = rawUrl?.replace(/\/+$/, '').replace(/\/rest\/v1$/, '')
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

export const configured = Boolean(url && key)
export const supabase = createClient(url || 'http://localhost', key || 'missing', {
  auth: { persistSession: false },
})
