import { type SupabaseClient, createClient } from "@supabase/supabase-js";

// Supabase only handles the organizer's sign-in email. Right after the link is
// opened, its access token is traded for our own session cookie (POST
// /api/auth/supabase), so nothing is kept in the browser (persistSession: false).
//
// "implicit" flow: the emailed link carries the session itself, so it works even
// when opened on a different device or browser than the one that asked for it.

let client: SupabaseClient | null | undefined;

export function supabase(): SupabaseClient | null {
  if (client === undefined) {
    const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
    client = url && key ? createClient(url, key, { auth: { flowType: "implicit", persistSession: false, detectSessionInUrl: true } }) : null;
  }
  return client;
}
