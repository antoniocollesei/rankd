// Supabase client (auth + cloud sync).
// The publishable key is public by design; Row Level Security protects data.
import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = 'https://whtqorjpeaelkifsafnq.supabase.co'
const SUPABASE_KEY = 'sb_publishable_Tk_ww2j7Oc9ESksP4PrqjA_k2b29Z6N'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)